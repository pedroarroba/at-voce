import { Painted, usePaintGroup } from "../Painted.tsx";
import { useEffect, useMemo, useRef, type ReactNode } from "react";
import { animate, motion, motionValue, useTransform, type MotionValue } from "motion/react";
import { CAM_H, CAM_W, LENS, SLOT_Y, cameraArt } from "../../art/camera.ts";

/** Todos os “músculos” da câmera, animados pela sequência de disparo e pelo repouso. */
export type CameraRig = {
  press: MotionValue<number>; // 0–1: corpo comprime, botão afunda
  lens: MotionValue<number>; // 0–1: objetiva avança
  ringA: MotionValue<number>; // graus
  ringB: MotionValue<number>;
  iris: MotionValue<number>; // 0 aberto · 1 fechado
  flash: MotionValue<number>;
  shake: MotionValue<number>; // graus
  recoil: MotionValue<number>; // % da altura
  tilt: MotionValue<number>; // graus, inclina para o toque
  breathe: MotionValue<number>;
  glint: MotionValue<number>; // reflexo passando no vidro
  eject: MotionValue<number>; // 0–1: filme saindo da fenda
  bend: MotionValue<number>; // flexão do papel saindo (graus)
};

export function makeRig(): CameraRig {
  const mv = () => motionValue(0);
  return {
    press: mv(),
    lens: mv(),
    ringA: mv(),
    ringB: mv(),
    iris: mv(),
    flash: mv(),
    shake: mv(),
    recoil: mv(),
    tilt: mv(),
    breathe: mv(),
    glint: mv(),
    eject: mv(),
    bend: mv(),
  };
}

/**
 * Movimento de repouso: respiração quase imperceptível, reflexos passando no
 * vidro de vez em quando e pausas sem movimento. Nada em laço mecânico.
 */
export function useIdle(rig: CameraRig, enabled: boolean) {
  useEffect(() => {
    if (!enabled) return;
    let alive = true;
    const timers: ReturnType<typeof setTimeout>[] = [];
    const later = (fn: () => void, ms: number) => timers.push(setTimeout(() => alive && fn(), ms));
    const breathe = () => {
      if (document.visibilityState === "visible") {
        const d = 4.5 + Math.random() * 3;
        animate(rig.breathe, [0, 1, 0], { duration: d, ease: "easeInOut" });
        later(breathe, d * 1000 + 800 + Math.random() * 3500);
      } else later(breathe, 4000);
    };
    const glint = () => {
      if (document.visibilityState === "visible") {
        rig.glint.set(0);
        animate(rig.glint, 1, { duration: 1.4, ease: [0.4, 0, 0.2, 1] });
      }
      later(glint, 6500 + Math.random() * 7000);
    };
    later(breathe, 600);
    later(glint, 2500 + Math.random() * 3000);
    return () => {
      alive = false;
      timers.forEach(clearTimeout);
    };
  }, [rig, enabled]);
}

const pct = (v: number, of: number) => `${(v / of) * 100}%`;
const origin = `${pct(LENS.x, CAM_W)} ${pct(LENS.y, CAM_H)}`;

function Layer({ html, className, style, onReady }: { html: string; className?: string; style?: Record<string, unknown>; onReady?: () => void }) {
  return (
    <motion.div className={`cam-layer ${className ?? ""}`} style={{ transformOrigin: origin, ...style }}>
      <Painted svg={html} pad={0.12} quality={1.25} priority onReady={onReady} />
    </motion.div>
  );
}

/**
 * A câmera pintada, em camadas: sombra de contato, corpo, fenda, flash, botão,
 * objetiva (cano, dois anéis, vidro, diafragma, reflexos) e enfeites botânicos.
 * `photo` é o filme que sai pela fenda (já mascarado pela própria fenda).
 */
export function CameraArt({ rig, prefix, photo, photoAspect = 0.8 }: { rig: CameraRig; prefix: string; photo?: ReactNode; photoAspect?: number }) {
  // como bitmaps, os ids dos filtros não colidem: as duas câmeras dividem a mesma pintura
  const art = useMemo(() => cameraArt(prefix && "cam"), [prefix]);
  const [artReady, onArt] = usePaintGroup(13);

  const bodyRotate = useTransform(() => rig.tilt.get() + rig.shake.get());
  const bodyY = useTransform(() => `${rig.recoil.get()}%`);
  const bodyScale = useTransform(() => 1 - rig.press.get() * 0.03 + rig.breathe.get() * 0.008);
  const shadowScaleX = useTransform(() => 1 - rig.press.get() * 0.07 + rig.breathe.get() * 0.012);
  const shadowOpacity = useTransform(() => 0.78 + rig.press.get() * 0.22 - rig.breathe.get() * 0.06);
  const buttonY = useTransform(() => `${rig.press.get() * 1.3}%`);
  const buttonScale = useTransform(() => 1 - rig.press.get() * 0.06);
  const lensScale = useTransform(() => 1 + rig.lens.get() * 0.075 + rig.breathe.get() * 0.004);
  const lensY = useTransform(() => `${-rig.lens.get() * 0.8}%`);
  const ringA = useTransform(() => rig.ringA.get());
  const ringB = useTransform(() => rig.ringB.get());
  const irisScale = useTransform(() => rig.iris.get());
  const reflX = useTransform(() => `${(rig.glint.get() - 0.5) * 3.2 + rig.lens.get() * 1.2}%`);
  const reflY = useTransform(() => `${rig.lens.get() * -0.6}%`);
  const reflOpacity = useTransform(() => 0.72 + Math.sin(rig.glint.get() * Math.PI) * 0.28);
  const flashOpacity = useTransform(() => rig.flash.get());
  const decorRotate = useTransform(() => rig.breathe.get() * 2.5 - rig.shake.get() * 2);

  // o filme: largura de 37% da câmera, saindo da fenda para cima
  const filmW = 0.37;
  const filmHpx = (filmW * CAM_W) / photoAspect; // altura em unidades do desenho
  const clipTop = -(filmHpx + 18);
  const clipH = SLOT_Y - clipTop;
  const filmY = useTransform(() => `${-rig.eject.get() * 100}%`);
  const filmRotX = useTransform(() => rig.bend.get());

  return (
    <div className="cam" aria-hidden="true" style={{ opacity: artReady ? 1 : 0, transition: "opacity 0.4s ease" }}>
      <Layer html={art.shadow} className="cam-shadow" style={{ scaleX: shadowScaleX, opacity: shadowOpacity }} onReady={onArt} />
      <motion.div className="cam-rig" style={{ rotate: bodyRotate, y: bodyY, scale: bodyScale, transformOrigin: "50% 86%" }}>
        <Layer html={art.body} onReady={onArt} />
        {photo !== undefined && (
          <div className="cam-film-clip" style={{ top: pct(clipTop, CAM_H), height: pct(clipH, CAM_H) }}>
            <motion.div
              className="cam-film"
              style={{
                width: `${filmW * 100}%`,
                left: `${(0.5 - filmW / 2) * 100}%`,
                aspectRatio: photoAspect,
                y: filmY,
                rotateX: filmRotX,
                transformPerspective: 500,
              }}
            >
              {photo}
            </motion.div>
          </div>
        )}
        <Layer html={art.slot} onReady={onArt} />
        <Layer html={art.decor} style={{ rotate: decorRotate, transformOrigin: `${pct(214, CAM_W)} ${pct(160, CAM_H)}` }} onReady={onArt} />
        <Layer html={art.flash} onReady={onArt} />
        <Layer html={art.flashGlow} style={{ opacity: flashOpacity }} onReady={onArt} />
        <Layer html={art.button} style={{ y: buttonY, scale: buttonScale, transformOrigin: `${pct(54, CAM_W)} ${pct(120, CAM_H)}` }} onReady={onArt} />
        <motion.div className="cam-layer" style={{ scale: lensScale, y: lensY, transformOrigin: origin }}>
          <Layer html={art.barrel} onReady={onArt} />
          <Layer html={art.ringA} style={{ rotate: ringA }} onReady={onArt} />
          <Layer html={art.ringB} style={{ rotate: ringB }} onReady={onArt} />
          <Layer html={art.glass} onReady={onArt} />
          <Layer html={art.iris} style={{ scale: irisScale }} onReady={onArt} />
          <Layer html={art.reflections} style={{ x: reflX, y: reflY, opacity: reflOpacity }} onReady={onArt} />
        </motion.div>
      </motion.div>
    </div>
  );
}

/** Câmera parada na mesa, com o mesmo repouso vivo. */
export function useStaticRig() {
  return useRef(makeRig()).current;
}
