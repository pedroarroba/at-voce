import { forwardRef, useCallback, useEffect, useImperativeHandle, useRef, useState, type PointerEvent as RPointerEvent } from "react";
import { createPortal } from "react-dom";
import { animate, motion, useTransform } from "motion/react";
import { CameraArt, makeRig, useIdle } from "./WatercolorCamera.tsx";
import { UnlockNote } from "./UnlockNote.tsx";
import { PolaroidPaper } from "./PhysicalPolaroid.tsx";
import { frameFor } from "../../memories/frame.ts";
import { preparePhotos, useVault, vaultState } from "../../memories/vault.ts";
import { useCalmMotion } from "../../lib/motionPref.ts";
import { haptic } from "../../lib/intro.ts";
import { sfx } from "../../lib/sound.ts";
import { paint } from "../../lib/paint.ts";
import { tableSurface } from "../../art/table.ts";
import { computeLayout } from "../../memories/layout.ts";

export type Rect = { x: number; y: number; w: number; h: number };
/** De onde a mesa começa: a foto que acabou de sair e a câmera, em coordenadas de tela. */
export type Origin = { photo: Rect; camera: Rect };
export type CameraHandle = { rect: () => Rect | null; reset: () => void; focus: () => void };

/** Pinta o tampo da mesa antes de ela abrir (é a maior aquarela do app). */
function paintTable() {
  const photos = vaultState().photos;
  if (!photos.length) return;
  const l = computeLayout(innerWidth, innerHeight, photos.map((p) => ({ w: p.w, h: p.h })));
  void paint(tableSurface(l.W, l.H), l.W, l.H, { quality: 0.5, priority: true });
}

const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));
const toRect = (r: DOMRect): Rect => ({ x: r.left, y: r.top, w: r.width, h: r.height });

/**
 * A câmera da tela principal. Tocar nela dispara a sequência completa:
 * toque físico → foco → obturador e flash → filme saindo pela fenda → mesa.
 */
export const MemoriesCamera = forwardRef<
  CameraHandle,
  { onStage: (stage: "idle" | "focus") => void; onShoot: (origin: Origin) => void; hidden: boolean }
>(function MemoriesCamera({ onStage, onShoot, hidden }, ref) {
  const reduced = useCalmMotion();
  const vault = useVault();
  const rig = useRef(makeRig()).current;
  const camRef = useRef<HTMLSpanElement>(null);
  const buttonRef = useRef<HTMLButtonElement>(null);
  const filmRef = useRef<HTMLDivElement>(null);
  const busy = useRef(false);
  const [asking, setAsking] = useState(false);
  const [showFilm, setShowFilm] = useState(false);

  useIdle(rig, !reduced && !hidden);

  // com a tela parada, adianta a pintura da mesa (sem disputar com a abertura do app)
  const photoCount = vault.photos.length;
  useEffect(() => {
    if (!photoCount) return;
    const idle = (window as { requestIdleCallback?: (cb: () => void, o?: { timeout: number }) => number }).requestIdleCallback;
    const t = setTimeout(() => (idle ? idle(paintTable, { timeout: 3000 }) : paintTable()), 4000);
    return () => clearTimeout(t);
  }, [photoCount]);

  const first = vault.photos[0];
  const frame = first ? frameFor(first.w, first.h, 100) : null;

  const resetRig = useCallback(() => {
    for (const k of Object.keys(rig) as (keyof typeof rig)[]) if (k !== "breathe" && k !== "glint") rig[k].set(0);
    setShowFilm(false);
    busy.current = false;
  }, [rig]);

  useImperativeHandle(
    ref,
    () => ({
      rect: () => (camRef.current ? toRect(camRef.current.getBoundingClientRect()) : null),
      reset: resetRig,
      focus: () => buttonRef.current?.focus({ preventScroll: true }),
    }),
    [resetRig],
  );

  const shoot = useCallback(async () => {
    preparePhotos();
    paintTable();
    onStage("focus");
    setShowFilm(true);
    const spring = { type: "spring", stiffness: 320, damping: 20 } as const;

    if (reduced) {
      animate(rig.press, 0, { duration: 0.15 });
      animate(rig.eject, 0.92, { duration: 0.35, ease: "easeOut" });
      sfx.shutter();
      await wait(420);
    } else {
      // 02 · foco (150–450 ms)
      animate(rig.press, 0, { type: "spring", stiffness: 500, damping: 26 });
      animate(rig.lens, 1, spring);
      animate(rig.ringA, 68, { duration: 0.3, ease: [0.3, 0, 0.2, 1] });
      animate(rig.ringB, -42, { duration: 0.32, ease: [0.3, 0, 0.2, 1] });
      animate(rig.tilt, 0, { type: "spring", stiffness: 200, damping: 18 });
      sfx.focus();
      await wait(300);
      // 03 · obturador (450–650 ms): um único flash suave, coice e tremor mínimos
      sfx.shutter();
      haptic(14);
      animate(rig.flash, [0, 1, 0], { duration: 0.32, times: [0, 0.12, 1], ease: "easeOut" });
      animate(rig.iris, [0, 1, 1, 0], { duration: 0.17, times: [0, 0.4, 0.55, 1] });
      animate(rig.recoil, [0, -2.2, 0.6, 0], { duration: 0.24, ease: "easeOut" });
      animate(rig.shake, [0, -1.3, 1, -0.5, 0.2, 0], { duration: 0.3, ease: "easeOut" });
      await wait(200);
      // 04 · o filme sai pelos roletes (650–1600 ms), com pequenos trancos
      sfx.rollers(0.92);
      animate(rig.eject, [0, 0.15, 0.16, 0.47, 0.49, 0.85, 0.92], {
        duration: 0.95,
        times: [0, 0.17, 0.24, 0.52, 0.58, 0.88, 1],
        ease: "easeInOut",
      });
      animate(rig.bend, [0, -9, -3, -7, 2, -1, 0], { duration: 1.05, ease: "easeInOut" });
      animate(rig.lens, 0, { type: "spring", stiffness: 120, damping: 18, delay: 0.35 });
      await wait(950);
    }

    const film = filmRef.current?.getBoundingClientRect();
    const cam = camRef.current?.getBoundingClientRect();
    if (film && cam) onShoot({ photo: toRect(film), camera: toRect(cam) });
  }, [onShoot, onStage, reduced, rig]);

  const start = useCallback(
    (e?: RPointerEvent<HTMLButtonElement>) => {
      if (busy.current || hidden) return;
      busy.current = true;
      haptic(10);
      sfx.press();
      // 01 · toque físico (0–150 ms): comprime, botão afunda, inclina para o dedo
      let dir = 0;
      if (e && camRef.current) {
        const r = camRef.current.getBoundingClientRect();
        dir = Math.max(-1, Math.min(1, ((e.clientX - r.left) / r.width - 0.5) * 2));
      }
      if (!reduced) animate(rig.tilt, dir * 2.4, { type: "spring", stiffness: 600, damping: 30 });
      animate(rig.press, 1, { type: "spring", stiffness: 900, damping: 32 });
      setTimeout(() => {
        if (vaultState().status === "ready") void shoot();
        else setAsking(true);
      }, 150);
    },
    [hidden, reduced, rig, shoot],
  );

  // proximidade: no computador, a câmera se inclina de leve na direção do cursor
  const onHover = (e: RPointerEvent<HTMLButtonElement>) => {
    if (busy.current || reduced || e.pointerType !== "mouse" || !camRef.current) return;
    const r = camRef.current.getBoundingClientRect();
    const dx = (e.clientX - (r.left + r.width / 2)) / r.width;
    animate(rig.tilt, Math.max(-1, Math.min(1, dx)) * 1.6, { type: "spring", stiffness: 120, damping: 16 });
  };
  const onLeave = () => !busy.current && animate(rig.tilt, 0, { type: "spring", stiffness: 120, damping: 16 });

  useEffect(() => {
    if (!hidden) return;
    // a mesa assumiu: a foto que saiu já está lá; a câmera volta ao repouso escondida
    const t = setTimeout(resetRig, 700);
    return () => clearTimeout(t);
  }, [hidden, resetRig]);

  const flashOpacity = useTransform(() => rig.flash.get() * 0.32);

  return (
    <>
      <button
        ref={buttonRef}
        type="button"
        className="memories-button"
        aria-haspopup="dialog"
        aria-label="Nossas memórias. Toque para reviver."
        onPointerDown={(e) => {
          if (e.pointerType === "mouse" && e.button !== 0) return;
          start(e);
        }}
        onKeyDown={(e) => {
          if (e.key === "Enter" || e.key === " ") {
            e.preventDefault();
            start();
          }
        }}
        onPointerMove={onHover}
        onPointerLeave={onLeave}
      >
        <span ref={camRef} className="memories-cam">
          <CameraArt
            rig={rig}
            prefix="cm"
            photoAspect={frame ? frame.w / frame.h : 0.8}
            photo={
              showFilm && first && frame ? (
                <div ref={filmRef} className="cam-film-paper">
                  <PolaroidPaper photo={first} frame={frame} total={vault.photos.length} fluid />
                </div>
              ) : null
            }
          />
        </span>
        <span className="memories-text" aria-hidden="true">
          <span className="memories-title">Nossas memórias</span>
          <span className="memories-hint">Toque para reviver.</span>
        </span>
      </button>
      {createPortal(<motion.div className="screen-flash" style={{ opacity: flashOpacity }} aria-hidden="true" />, document.body)}
      <UnlockNote
        open={asking}
        onUnlocked={() => {
          setAsking(false);
          void shoot();
        }}
        onCancel={() => {
          setAsking(false);
          animate(rig.press, 0, { type: "spring", stiffness: 400, damping: 24 });
          animate(rig.tilt, 0, { type: "spring", stiffness: 200, damping: 20 });
          busy.current = false;
          onStage("idle");
          buttonRef.current?.focus({ preventScroll: true });
        }}
      />
    </>
  );
});
