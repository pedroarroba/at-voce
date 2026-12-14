import { useCallback, useEffect, useRef, useState } from "react";
import { AnimatePresence, motion, MotionConfig, useTransform } from "motion/react";
import { forceMotion, useCalmMotion } from "./lib/motionPref.ts";
import { config } from "./config.ts";
import { Background } from "./components/Background.tsx";
import { Sunflower } from "./components/Sunflower.tsx";
import { Countdown } from "./components/Countdown.tsx";
import { TravelRoute } from "./components/TravelRoute.tsx";
import { LetterButton, LetterDialog } from "./components/Letter.tsx";
import { Reunion } from "./components/Reunion.tsx";
import { MemoriesCamera, type CameraHandle, type Origin } from "./components/memories/MemoriesCamera.tsx";
import { MemoryTable } from "./components/memories/MemoryTable.tsx";
import { useReunited } from "./lib/clock.ts";
import { targetShort, targetLong } from "./lib/countdown.ts";
import { startTheme } from "./lib/theme.ts";
import { startParallax, tiltX, tiltY } from "./lib/parallax.ts";
import { attachCanvas } from "./lib/petals.ts";
import { beat, playIntro } from "./lib/intro.ts";
import { setSceneCovered } from "./lib/scene.ts";
import { initVault, useVault } from "./memories/vault.ts";

const rise = (delay: number) => ({
  initial: { opacity: 0, y: playIntro ? 12 : 4 },
  animate: { opacity: 1, y: 0 },
  transition: { delay, duration: playIntro ? 0.8 : 0.4, ease: [0.22, 1, 0.36, 1] as const },
});

type MemPhase = "idle" | "focus" | "open" | "leaving";

export default function App() {
  const reunited = useReunited();
  const reduced = useCalmMotion();
  const vault = useVault();
  const [letterOpen, setLetterOpen] = useState(false);
  // se a espera termina com o app aberto, a celebração é completa
  const [arrivedLive] = useState(() => !reunited);
  const fresh = reunited && arrivedLive;

  // memórias: câmera → mesa → câmera
  const [memPhase, setMemPhase] = useState<MemPhase>("idle");
  const [origin, setOrigin] = useState<Origin | null>(null);
  const cameraRef = useRef<CameraHandle>(null);

  useEffect(() => startTheme(), []);
  useEffect(() => (reduced ? undefined : startParallax()), [reduced]);
  useEffect(() => void initVault(), []);
  useEffect(() => setSceneCovered(memPhase === "open"), [memPhase]);

  const canvasRef = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    attachCanvas(canvasRef.current);
    return () => attachCanvas(null);
  }, []);

  const textX = useTransform(tiltX, (v) => v * 2);
  const textY = useTransform(tiltY, (v) => v * 1.5);
  const openLetter = useCallback(() => setLetterOpen(true), []);
  const closeLetter = useCallback(() => setLetterOpen(false), []);

  const onCameraStage = useCallback((stage: "idle" | "focus") => setMemPhase(stage), []);
  const onShoot = useCallback((o: Origin) => {
    setOrigin(o);
    setMemPhase("open");
    document.documentElement.classList.add("no-scroll");
  }, []);
  const onTableLeaving = useCallback(() => setMemPhase("leaving"), []);
  const onTableClosed = useCallback(() => {
    setOrigin(null);
    setMemPhase("idle");
    document.documentElement.classList.remove("no-scroll");
    cameraRef.current?.reset();
    // o app só deixa de ser “inert” no próximo render: o foco volta depois dele
    setTimeout(() => cameraRef.current?.focus(), 60);
  }, []);

  const covered = memPhase === "open";
  const camCenter = origin ? { x: origin.camera.x + origin.camera.w / 2, y: origin.camera.y + origin.camera.h / 2 + scrollY } : null;

  return (
    <MotionConfig reducedMotion={forceMotion ? "never" : "user"}>
      <Background />
      <motion.div
        className="app"
        data-reunited={reunited || undefined}
        data-shooting={memPhase === "focus" || undefined}
        inert={memPhase === "open" || memPhase === "leaving" ? true : undefined}
        // a câmera virtual mergulha na foto: a tela principal se aproxima e se dissolve
        animate={covered ? { scale: reduced ? 1 : 1.08, opacity: 0 } : { scale: 1, opacity: 1 }}
        transition={covered ? { duration: 0.85, ease: [0.45, 0, 0.2, 1] } : { duration: 0.9, ease: [0.22, 1, 0.36, 1], delay: 0.15 }}
        style={camCenter ? { transformOrigin: `${camCenter.x}px ${camCenter.y}px` } : undefined}
      >
        <motion.header className="masthead" {...rise(0.05)}>
          <span className="brand">{config.textos.titulo}</span>
          <time className="masthead-date" dateTime="2027-08-23" aria-label={targetLong}>
            {targetShort}
          </time>
        </motion.header>

        <main className="stage">
          <div className="hero-wrap">
            <Sunflower bloom={reunited} />
          </div>

          <motion.div className="content" style={{ x: textX, y: textY }}>
            <AnimatePresence mode="wait" initial={false}>
              {reunited ? (
                <Reunion key="reencontro" fresh={fresh} />
              ) : (
                <motion.section
                  key="espera"
                  className="waiting"
                  exit={{ opacity: 0, transition: { duration: 0.9, delay: 0.5 } }}
                >
                  <motion.h1 className="headline" {...rise(beat.headline)}>
                    <span className="headline-line">{config.textos.manchete[0]}</span>
                    <span className="headline-line">
                      {config.textos.manchete[1]} <em className="hand">{config.textos.mancheteDestaque}</em>.
                    </span>
                  </motion.h1>
                  <motion.p className="supporting" {...rise(beat.headline + 0.12)}>
                    {config.textos.apoio}
                  </motion.p>
                  <Countdown />
                </motion.section>
              )}
            </AnimatePresence>

            <motion.div className="keepsakes" layout="position" {...rise(beat.countdown + 0.45)}>
              <LetterButton open={letterOpen} onOpen={openLetter} />
              {vault.status !== "absent" && vault.status !== "checking" && (
                <MemoriesCamera ref={cameraRef} onStage={onCameraStage} onShoot={onShoot} hidden={memPhase === "open"} />
              )}
            </motion.div>

            <motion.div className="route-wrap" layout="position" {...rise(beat.route)}>
              <TravelRoute arrived={reunited} />
            </motion.div>
          </motion.div>
        </main>
      </motion.div>
      <canvas ref={canvasRef} className="petal-canvas" aria-hidden="true" />
      <LetterDialog open={letterOpen} onClose={closeLetter} />
      {origin && memPhase !== "idle" && memPhase !== "focus" && (
        <MemoryTable origin={origin} onLeaving={onTableLeaving} onClosed={onTableClosed} />
      )}
    </MotionConfig>
  );
}
