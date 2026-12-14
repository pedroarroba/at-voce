import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { animate, motion, useMotionValue, useTransform } from "motion/react";
import { useCalmMotion } from "../../lib/motionPref.ts";
import { sfx } from "../../lib/sound.ts";
import { haptic } from "../../lib/intro.ts";
import { useVault } from "../../memories/vault.ts";
import { PhotoPhysicsEngine, type Pose } from "../../memories/PhotoPhysicsEngine.ts";
import { cameraSlot, computeLayout, loadArrangement, organizedTargets, saveArrangement, scatterTargets, type Layout } from "../../memories/layout.ts";
import { PolaroidPaper } from "./PhysicalPolaroid.tsx";
import { CameraArt, makeRig, useIdle } from "./WatercolorCamera.tsx";
import { MemoryControls, SoundToggle } from "./MemoryControls.tsx";
import { TableAtmosphere, TableSurface } from "./WatercolorEnvironment.tsx";
import { PhotoLightbox, type ScreenPose } from "./PhotoLightbox.tsx";
import type { Origin } from "./MemoriesCamera.tsx";

const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));
const clamp = (v: number, a: number, b: number) => Math.min(b, Math.max(a, v));

/**
 * A mesa de memórias: vista de cima, as fotos caem da câmera e se espalham
 * sobre a madeira pintada. Cada foto é um objeto físico que se pega, arrasta,
 * arremessa, gira e amplia.
 */
export function MemoryTable({ origin, onLeaving, onClosed }: { origin: Origin; onLeaving: () => void; onClosed: () => void }) {
  const calm = useCalmMotion();
  const { photos } = useVault();
  const ids = useMemo(() => photos.map((p) => p.id), [photos]);
  const dims = useMemo(() => photos.map((p) => ({ w: p.w, h: p.h })), [photos]);
  const dimsKey = dims.map((d) => `${d.w}x${d.h}`).join(",");

  const [vp, setVp] = useState({ w: innerWidth, h: innerHeight });
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const layout = useMemo(() => computeLayout(vp.w, vp.h, dims), [vp.w, vp.h, dimsKey]);
  const layoutRef = useRef<Layout>(layout);

  const [phase, setPhase] = useState<"entering" | "open" | "leaving">("entering");
  const [focus, setFocus] = useState<number | null>(null);

  const panX = useMotionValue(0);
  const panY = useMotionValue(0);
  const reveal = useMotionValue(calm ? 1 : 0);
  const fade = useMotionValue(calm ? 1 : 0);
  const opacity = useTransform(fade, (v) => 1 - v);
  const maskCenter = useRef({ x: origin.photo.x + origin.photo.w / 2, y: origin.photo.y + origin.photo.h / 2 });
  const maxR = Math.hypot(vp.w, vp.h) + 140;
  const mask = useTransform(() => {
    const v = reveal.get();
    if (v >= 0.999) return "none";
    const r = v * maxR;
    const { x, y } = maskCenter.current;
    return `radial-gradient(circle at ${x}px ${y}px, #000 ${Math.max(0, r - 150)}px, transparent ${r}px)`;
  });

  const rootRef = useRef<HTMLDivElement>(null);
  const engine = useState(
    () =>
      new PhotoPhysicsEngine({
        toWorld: (x, y) => ({ x: x - panX.get(), y: y - panY.get() }),
        onLand: (a) => sfx.land(a),
        onSlide: (a) => sfx.slide(a),
        onPick: () => {
          sfx.pick();
          haptic(6);
        },
        onOpen: (id) => {
          const i = idsRef.current.indexOf(id);
          if (i >= 0) openPhoto(i);
        },
        onRest: () => {
          if (phaseRef.current === "open") saveArrangement(engineRef.current!.serialize());
        },
      }),
  )[0];
  const engineRef = useRef(engine);
  const idsRef = useRef(ids);
  idsRef.current = ids;
  const phaseRef = useRef(phase);
  phaseRef.current = phase;
  engine.reduced = calm;

  // câmera da mesa: mesma pintura, com vida própria em repouso
  const tableRig = useRef(makeRig()).current;
  useIdle(tableRig, !calm && phase !== "leaving");
  const camFrom = useMemo(() => {
    const c = layout.camera;
    return {
      x: origin.camera.x + origin.camera.w / 2 - c.x,
      y: origin.camera.y + origin.camera.h / 2 - c.y,
      scale: origin.camera.w / c.w,
      rotate: 0,
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  const camX = useMotionValue(calm ? 0 : camFrom.x);
  const camY = useMotionValue(calm ? 0 : camFrom.y);
  const camS = useMotionValue(calm ? 1 : camFrom.scale);
  const camR = useMotionValue(calm ? layout.camera.rot : 0);

  // ── pan da mesa (quando ela é maior que a tela) ──
  const clampPan = useCallback(
    (l = layoutRef.current) => {
      panX.set(clamp(panX.get(), Math.min(0, l.vw - l.W), 0));
      panY.set(clamp(panY.get(), Math.min(0, l.vh - l.H), 0));
    },
    [panX, panY],
  );

  useEffect(() => {
    let t: ReturnType<typeof setTimeout>;
    const onResize = () => {
      clearTimeout(t);
      t = setTimeout(() => setVp({ w: innerWidth, h: innerHeight }), 120);
    };
    addEventListener("resize", onResize);
    return () => {
      clearTimeout(t);
      removeEventListener("resize", onResize);
    };
  }, []);

  // girou o aparelho / mudou o tamanho: a mesa se adapta e cada foto mantém a posição relativa
  useLayoutEffect(() => {
    const prev = layoutRef.current;
    layoutRef.current = layout;
    if (prev === layout) return;
    engine.setBodies(ids.map((id, i) => ({ id, w: layout.frames[i].w, h: layout.frames[i].h })));
    engine.resizeWorld(layout.W, layout.H);
    camR.set(layout.camera.rot);
    clampPan(layout);
  }, [layout, engine, ids, clampPan, camR]);

  // ── entrada ──
  useLayoutEffect(() => {
    const l = layoutRef.current;
    engine.setWorld(l.W, l.H);
    engine.setBodies(ids.map((id, i) => ({ id, w: l.frames[i].w, h: l.frames[i].h })));
    rootRef.current?.querySelectorAll<HTMLElement>(".pol").forEach((el) => engine.attach(el.dataset.id!, el));

    const saved = loadArrangement();
    const keep: Record<string, Pose> = {};
    for (const id of ids) {
      const s = saved[id];
      if (s) keep[id] = { x: s.x * l.W, y: s.y * l.H, a: s.a, s: s.s };
    }
    const targets = scatterTargets(l, ids, keep, { x: l.vw / 2, y: l.vh * 0.5 });
    // ordem de empilhamento salva (as de cima continuam por cima)
    const order = ids.map((id, i) => ({ id, i, l: saved[id]?.l ?? 1000 + i })).sort((p, q) => p.l - q.l);

    if (calm) {
      order.forEach(({ id, i }, k) => engine.place(id, targets[i], k + 1));
      animate(fade, 0, { duration: 0.3 });
      setTimeout(() => setPhase("open"), 200);
      return () => engine.destroy();
    }

    animate(reveal, 1, { duration: 0.95, ease: [0.45, 0, 0.2, 1] });
    animate(camX, 0, { type: "spring", stiffness: 70, damping: 16 });
    animate(camY, 0, { type: "spring", stiffness: 70, damping: 16 });
    animate(camS, 1, { type: "spring", stiffness: 80, damping: 17 });
    animate(camR, l.camera.rot, { type: "spring", stiffness: 60, damping: 14 });

    // a primeira foto é a que acabou de sair da câmera: a câmera virtual se aproxima e ela pousa
    const o = origin.photo;
    const f0 = l.frames[0];
    engine.throwTo(ids[0], { x: o.x + o.w / 2, y: o.y + o.h / 2, z: 240, a: 0, s: o.w / f0.w }, targets[0], 0, {
      vz: 40,
      settle: !!keep[ids[0]],
      keepAngle: true,
    });
    // as outras saem da câmera, uma a uma, em ritmos diferentes
    const slot = cameraSlot(l);
    let t = 620;
    order
      .filter(({ i }) => i !== 0)
      .forEach(({ id, i }) => {
        t += 55 + Math.random() * 70;
        engine.throwTo(id, { x: slot.x, y: slot.y, z: 130 + Math.random() * 90, a: l.camera.rot + (Math.random() - 0.5) * 20, s: 0.5 }, targets[i], t, {
          settle: !!keep[id],
        });
      });
    engine.setSpreading(Object.keys(keep).length === 0);
    const opened = setTimeout(() => setPhase("open"), 1100);
    return () => {
      clearTimeout(opened);
      engine.destroy();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // ── foto ampliada ──
  const openPhoto = useCallback(
    (i: number) => {
      if (phaseRef.current !== "open") return;
      haptic(8);
      setFocus(i);
      engine.setHidden(idsRef.current[i], true);
      engine.frozen = true;
    },
    [engine],
  );

  const screenPose = useCallback(
    (i: number): ScreenPose => {
      const p = engine.pose(idsRef.current[i]);
      return { cx: p.x + panX.get(), cy: p.y + panY.get(), w: p.w * p.s * (1 + p.z / 900), a: p.a };
    },
    [engine, panX, panY],
  );

  // ao trocar de foto ampliada, a mesa mostra a anterior e esconde a atual
  const onIndexChange = useCallback(
    (from: number, to: number) => {
      engine.setHidden(idsRef.current[from], false);
      engine.setHidden(idsRef.current[to], true);
      // traz a foto para a vista, para que ela volte a um lugar visível
      const l = layoutRef.current;
      const p = engine.pose(idsRef.current[to]);
      const tx = clamp(l.vw / 2 - p.x, Math.min(0, l.vw - l.W), 0);
      const ty = clamp(l.vh / 2 - p.y, Math.min(0, l.vh - l.H), 0);
      panX.set(tx);
      panY.set(ty);
    },
    [engine, panX, panY],
  );

  const onLightboxClosed = useCallback(
    (i: number) => {
      engine.setHidden(idsRef.current[i], false);
      engine.raise(idsRef.current[i]);
      engine.frozen = false;
      setFocus(null);
      requestAnimationFrame(() => rootRef.current?.querySelector<HTMLElement>(`.pol[data-id="${idsRef.current[i]}"]`)?.focus({ preventScroll: true }));
    },
    [engine],
  );

  // ── controles ──
  const busy = useRef(false);
  const viewCenter = () => ({ x: layoutRef.current.vw / 2 - panX.get(), y: layoutRef.current.vh * 0.52 - panY.get() });

  const gatherTo = (c: { x: number; y: number }, opts: { s?: number; z?: number; k?: number; stagger?: number; a?: number } = {}) =>
    idsRef.current.forEach((id, i) =>
      engine.seekTo(
        id,
        { x: c.x + (Math.random() - 0.5) * 16, y: c.y + (Math.random() - 0.5) * 16, a: (opts.a ?? 0) + (Math.random() - 0.5) * 14, s: opts.s ?? 0.92 },
        { delayMs: i * (opts.stagger ?? 16), k: opts.k ?? 70, zeta: 0.86, z: opts.z ?? 0 },
      ),
    );

  const scatter = async () => {
    if (busy.current || phaseRef.current !== "open") return;
    busy.current = true;
    const l = layoutRef.current;
    const c = viewCenter();
    sfx.slide(0.7);
    if (calm) {
      const targets = scatterTargets(l, idsRef.current, {}, c);
      idsRef.current.forEach((id, i) => engine.place(id, targets[i]));
      saveArrangement(engine.serialize());
      busy.current = false;
      return;
    }
    gatherTo(c, { z: 6 });
    await wait(560 + idsRef.current.length * 16);
    const targets = scatterTargets(l, idsRef.current, {}, c);
    engine.setSpreading(true);
    let t = 0;
    const order = idsRef.current.map((id, i) => ({ id, i })).sort(() => Math.random() - 0.5);
    order.forEach(({ id, i }) => {
      const p = engine.pose(id);
      engine.throwTo(id, { x: p.x, y: p.y, z: 60 + Math.random() * 90, a: p.a, s: p.s }, targets[i], t, { vz: 120 + Math.random() * 160 });
      t += 30 + Math.random() * 45;
    });
    setTimeout(() => (busy.current = false), t + 400);
  };

  const organize = () => {
    if (busy.current || phaseRef.current !== "open") return;
    const l = layoutRef.current;
    const targets = organizedTargets(l, idsRef.current.length);
    sfx.slide(0.5);
    idsRef.current.forEach((id, i) => {
      if (calm) engine.place(id, targets[i], i + 1);
      else {
        engine.raise(id);
        engine.seekTo(id, targets[i], { delayMs: i * 28, k: 48, zeta: 0.84 });
      }
    });
    if (calm) saveArrangement(engine.serialize());
  };

  const back = useCallback(async () => {
    if (phaseRef.current === "leaving") return;
    saveArrangement(engine.serialize());
    phaseRef.current = "leaving";
    setPhase("leaving");
    engine.frozen = true;
    if (calm) {
      onLeaving();
      await animate(fade, 1, { duration: 0.25 });
      onClosed();
      return;
    }
    const l = layoutRef.current;
    animate(panX, 0, { duration: 0.45, ease: [0.3, 0, 0.2, 1] });
    animate(panY, 0, { duration: 0.45, ease: [0.3, 0, 0.2, 1] });
    sfx.slide(0.6);
    // juntam-se numa pilha levemente irregular…
    gatherTo({ x: l.vw / 2, y: l.vh * 0.52 }, { z: 4, stagger: 14, k: 80 });
    await wait(620 + Math.min(500, idsRef.current.length * 14));
    // …e a pilha volta para dentro da câmera
    const slot = cameraSlot(l);
    gatherTo(slot, { s: 0.3, z: 30, k: 110, stagger: 10, a: l.camera.rot });
    await wait(320);
    onLeaving();
    const cam = rootRef.current?.querySelector(".table-camera")?.getBoundingClientRect();
    maskCenter.current = cam ? { x: cam.left + cam.width / 2, y: cam.top + cam.height / 2 } : { x: slot.x, y: slot.y };
    animate(reveal, 0, { duration: 0.8, ease: [0.5, 0, 0.75, 0] });
    animate(camX, camFrom.x, { type: "spring", stiffness: 90, damping: 18 });
    animate(camY, camFrom.y, { type: "spring", stiffness: 90, damping: 18 });
    animate(camS, camFrom.scale, { type: "spring", stiffness: 90, damping: 18 });
    animate(camR, 0, { type: "spring", stiffness: 90, damping: 18 });
    await wait(820);
    onClosed();
  }, [calm, camFrom, camR, camS, camX, camY, engine, fade, onClosed, onLeaving, panX, panY, reveal]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape" && focus === null) back();
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [back, focus]);

  // foco inicial no controle “Voltar” quando a mesa termina de abrir
  useEffect(() => {
    if (phase !== "open") return;
    rootRef.current?.querySelector<HTMLElement>(".table-action")?.focus({ preventScroll: true });
  }, [phase]);

  // arrastar a mesa (fora das fotos) para explorar; rodinha/trackpad também
  const panState = useRef<{ id: number; x: number; y: number; px: number; py: number; trail: { t: number; x: number; y: number }[] } | null>(null);
  const onSurfaceDown = (e: React.PointerEvent) => {
    if (phaseRef.current === "leaving" || focus !== null) return;
    const l = layoutRef.current;
    if (l.W <= l.vw && l.H <= l.vh) return;
    panX.stop();
    panY.stop();
    (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
    panState.current = { id: e.pointerId, x: e.clientX, y: e.clientY, px: panX.get(), py: panY.get(), trail: [] };
  };
  const onSurfaceMove = (e: React.PointerEvent) => {
    const s = panState.current;
    if (!s || s.id !== e.pointerId) return;
    const l = layoutRef.current;
    const rub = (v: number, min: number) => (v > 0 ? v * 0.3 : v < min ? min + (v - min) * 0.3 : v);
    panX.set(rub(s.px + e.clientX - s.x, Math.min(0, l.vw - l.W)));
    panY.set(rub(s.py + e.clientY - s.y, Math.min(0, l.vh - l.H)));
    s.trail.push({ t: performance.now(), x: e.clientX, y: e.clientY });
    if (s.trail.length > 8) s.trail.shift();
  };
  const onSurfaceUp = (e: React.PointerEvent) => {
    const s = panState.current;
    if (!s || s.id !== e.pointerId) return;
    panState.current = null;
    const l = layoutRef.current;
    const now = performance.now();
    const recent = s.trail.filter((q) => now - q.t < 100);
    const span = recent.length > 1 ? Math.max(0.016, (recent[recent.length - 1].t - recent[0].t) / 1000) : 1;
    const vx = recent.length > 1 ? (recent[recent.length - 1].x - recent[0].x) / span : 0;
    const vy = recent.length > 1 ? (recent[recent.length - 1].y - recent[0].y) / span : 0;
    const opts = { type: "inertia", power: 0.5, timeConstant: 320, bounceStiffness: 260, bounceDamping: 30 } as const;
    animate(panX, panX.get() + vx * 0.32, { ...opts, velocity: vx, min: Math.min(0, l.vw - l.W), max: 0 });
    animate(panY, panY.get() + vy * 0.32, { ...opts, velocity: vy, min: Math.min(0, l.vh - l.H), max: 0 });
  };

  // o navegador rola contêineres “overflow: hidden” para mostrar o foco: aqui quem rola é o pan
  useEffect(() => {
    const el = rootRef.current;
    if (!el) return;
    const onScroll = () => {
      if (el.scrollTop || el.scrollLeft) {
        el.scrollTop = 0;
        el.scrollLeft = 0;
      }
    };
    const onFocusIn = (e: FocusEvent) => {
      const target = e.target as HTMLElement;
      // só para foco pelo teclado; ao tocar, a foto já está debaixo do dedo
      if (!target.classList?.contains("pol") || !target.matches(":focus-visible")) return;
      const p = engine.pose(target.dataset.id!);
      const l = layoutRef.current;
      const sx = p.x + panX.get();
      const sy = p.y + panY.get();
      const mx = Math.min(p.w / 2 + 12, l.vw / 2);
      const my = Math.min(p.h / 2 + 12, l.vh / 2);
      let tx = panX.get();
      let ty = panY.get();
      if (sx < mx) tx += mx - sx;
      else if (sx > l.vw - mx) tx -= sx - (l.vw - mx);
      if (sy < l.header + my * 0.4) ty += l.header + my * 0.4 - sy;
      else if (sy > l.vh - l.footer - my * 0.4) ty -= sy - (l.vh - l.footer - my * 0.4);
      const spring = { type: "spring", stiffness: 160, damping: 26 } as const;
      animate(panX, clamp(tx, Math.min(0, l.vw - l.W), 0), spring);
      animate(panY, clamp(ty, Math.min(0, l.vh - l.H), 0), spring);
    };
    el.addEventListener("scroll", onScroll);
    el.addEventListener("focusin", onFocusIn);
    return () => {
      el.removeEventListener("scroll", onScroll);
      el.removeEventListener("focusin", onFocusIn);
    };
  }, [engine, panX, panY]);

  useEffect(() => {
    const el = rootRef.current;
    if (!el) return;
    const onWheel = (e: WheelEvent) => {
      if (focus !== null) return;
      e.preventDefault();
      if (e.ctrlKey) return;
      const l = layoutRef.current;
      const dx = e.shiftKey ? e.deltaY : e.deltaX;
      const dy = e.shiftKey ? 0 : e.deltaY;
      panX.set(clamp(panX.get() - dx, Math.min(0, l.vw - l.W), 0));
      panY.set(clamp(panY.get() - dy, Math.min(0, l.vh - l.H), 0));
    };
    el.addEventListener("wheel", onWheel, { passive: false });
    return () => el.removeEventListener("wheel", onWheel);
  }, [focus, panX, panY]);

  const l = layout;
  const canPan = l.W > l.vw + 2 || l.H > l.vh + 2;
  const rootStyle = calm ? {} : { WebkitMaskImage: mask, maskImage: mask };

  return createPortal(
    <motion.div
      ref={rootRef}
      className="memory-table"
      role="dialog"
      aria-modal="true"
      aria-labelledby="mesa-titulo"
      aria-describedby="mesa-ajuda"
      style={{ ...rootStyle, opacity }}
      data-phase={phase}
    >
      <motion.div
        className="table-world"
        style={{ width: l.W, height: l.H, x: panX, y: panY }}
        onPointerDown={onSurfaceDown}
        onPointerMove={onSurfaceMove}
        onPointerUp={onSurfaceUp}
        onPointerCancel={onSurfaceUp}
        data-pan={canPan || undefined}
      >
        <TableSurface W={l.W} H={l.H} decor={l.decor} />
        <motion.div
          className="table-camera"
          style={{
            left: l.camera.x - l.camera.w / 2,
            top: l.camera.y - l.camera.h / 2,
            width: l.camera.w,
            height: l.camera.h,
            x: camX,
            y: camY,
            scale: camS,
            rotate: camR,
          }}
          aria-hidden="true"
        >
          <CameraArt rig={tableRig} prefix="ct" />
        </motion.div>
        {photos.map((p, i) => {
          const f = l.frames[i];
          return (
            <div
              key={p.id}
              className="pol"
              data-id={p.id}
              role="button"
              tabIndex={0}
              aria-label={`Foto ${i + 1} de ${photos.length}`}
              aria-describedby="mesa-ajuda"
              style={{ width: f.w, height: f.h }}
            >
              <div className="pol-shadow-soft" />
              <div className="pol-shadow-contact" />
              <PolaroidPaper photo={p} frame={f} total={photos.length} />
            </div>
          );
        })}
      </motion.div>

      <TableAtmosphere panX={panX} panY={panY} calm={calm} />

      <motion.header
        className="table-header"
        initial={{ opacity: 0, y: -8 }}
        animate={{ opacity: phase === "leaving" ? 0 : 1, y: 0 }}
        transition={{ delay: phase === "entering" ? 0.55 : 0, duration: 0.6, ease: [0.22, 1, 0.36, 1] }}
      >
        <h2 id="mesa-titulo" className="table-title">
          Nossas memórias
        </h2>
        <p className="table-phrase">Um pouquinho de nós até o próximo abraço.</p>
      </motion.header>
      <p id="mesa-ajuda" className="sr-only">
        Arraste as fotos com o dedo; use dois dedos para girar e aproximar; toque duas vezes para ampliar. No teclado: setas movem a foto, Q e E
        giram, Enter amplia.
      </p>
      <motion.div className="table-sound-wrap" initial={{ opacity: 0 }} animate={{ opacity: phase === "leaving" ? 0 : 1 }} transition={{ delay: 0.8 }}>
        <SoundToggle />
      </motion.div>
      <MemoryControls visible={phase === "open"} onScatter={scatter} onOrganize={organize} onBack={back} />

      {focus !== null && (
        <PhotoLightbox photos={photos} start={focus} calm={calm} getPose={screenPose} onIndexChange={onIndexChange} onClosed={onLightboxClosed} />
      )}
    </motion.div>,
    document.body,
  );
}
