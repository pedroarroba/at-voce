import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, type PointerEvent as RPointerEvent } from "react";
import { animate, motion, useMotionValue, useTransform } from "motion/react";
import { frameFor, scaleFrame } from "../../memories/frame.ts";
import type { Photo } from "../../memories/vault.ts";
import { haptic } from "../../lib/intro.ts";

export type ScreenPose = { cx: number; cy: number; w: number; a: number };

const spring = { type: "spring", stiffness: 230, damping: 27, mass: 0.9 } as const;
const clamp = (v: number, a: number, b: number) => Math.min(b, Math.max(a, v));

/**
 * A foto ampliada: a mesma foto física sai da mesa, endireita e vem para o
 * centro (transição compartilhada). Arrastar para os lados troca de foto,
 * pinça ou toque duplo aproximam a imagem original, arrastar para baixo ou
 * tocar fora devolve a foto exatamente para onde ela estava.
 */
export function PhotoLightbox({
  photos,
  start,
  calm,
  getPose,
  onIndexChange,
  onClosed,
}: {
  photos: Photo[];
  start: number;
  calm: boolean;
  getPose: (index: number) => ScreenPose;
  onIndexChange: (from: number, to: number) => void;
  onClosed: (index: number) => void;
}) {
  const [index, setIndex] = useState(start);
  const [vp, setVp] = useState({ w: innerWidth, h: innerHeight });
  const photo = photos[index];
  const n = photos.length;

  const frame = useMemo(() => {
    const f = frameFor(photo.w, photo.h, 1000);
    const k = Math.min((vp.w - 28) / f.w, (vp.h - 132) / f.h);
    return scaleFrame(f, k);
  }, [photo.w, photo.h, vp]);
  const cy = vp.h / 2 - 14;

  const fx = useMotionValue(0);
  const fy = useMotionValue(0);
  const fr = useMotionValue(0);
  const fs = useMotionValue(1);
  const veil = useMotionValue(0);
  const zs = useMotionValue(1);
  const zx = useMotionValue(0);
  const zy = useMotionValue(0);
  const uiOpacity = useTransform(veil, [0.4, 1], [0, 1]);

  const closing = useRef(false);
  const closeRef = useRef<HTMLButtonElement>(null);
  const rootRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const onResize = () => setVp({ w: innerWidth, h: innerHeight });
    addEventListener("resize", onResize);
    return () => removeEventListener("resize", onResize);
  }, []);

  // abertura: parte da pose exata da foto na mesa
  useLayoutEffect(() => {
    const p = getPose(start);
    if (calm) {
      veil.set(0);
      animate(veil, 1, { duration: 0.25 });
    } else {
      fx.set(p.cx - vp.w / 2);
      fy.set(p.cy - cy);
      fs.set(p.w / frame.w);
      fr.set(p.a);
      animate(fx, 0, spring);
      animate(fy, 0, spring);
      animate(fs, 1, spring);
      animate(fr, 0, { ...spring, damping: 22 });
      animate(veil, 1, { duration: 0.35, ease: "easeOut" });
    }
    const t = setTimeout(() => closeRef.current?.focus({ preventScroll: true }), 60);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const resetZoom = useCallback(() => {
    animate(zs, 1, spring);
    animate(zx, 0, spring);
    animate(zy, 0, spring);
  }, [zs, zx, zy]);

  const close = useCallback(() => {
    if (closing.current) return;
    closing.current = true;
    resetZoom();
    if (calm) {
      animate(veil, 0, { duration: 0.2 }).then(() => onClosed(index));
      return;
    }
    const p = getPose(index);
    const back = { type: "spring", stiffness: 260, damping: 30 } as const;
    animate(fx, p.cx - vp.w / 2, back);
    animate(fy, p.cy - cy, back);
    animate(fs, p.w / frame.w, back);
    animate(fr, p.a, back);
    animate(veil, 0, { duration: 0.32, ease: "easeIn" });
    setTimeout(() => onClosed(index), 420);
  }, [calm, cy, frame.w, fr, fs, fx, fy, getPose, index, onClosed, resetZoom, veil, vp.w]);

  const go = useCallback(
    (dir: 1 | -1) => {
      const next = index + dir;
      if (next < 0 || next >= n || closing.current) {
        animate(fx, 0, spring);
        animate(fr, 0, spring);
        return;
      }
      haptic(6);
      resetZoom();
      const out = calm ? { duration: 0.12 } : { duration: 0.2, ease: [0.4, 0, 1, 1] as const };
      animate(fx, -dir * vp.w * 0.9, out).then(() => {
        onIndexChange(index, next);
        setIndex(next);
        fx.set(dir * vp.w * 0.6);
        fr.set(calm ? 0 : dir * 5);
        fy.set(0);
        animate(fx, 0, spring);
        animate(fr, 0, spring);
      });
    },
    [calm, fr, fx, fy, index, n, onIndexChange, resetZoom, vp.w],
  );

  // ── gestos ──
  const pointers = useRef(new Map<number, { x: number; y: number }>());
  const g = useRef({
    mode: "none" as "none" | "pending" | "swipe" | "dismiss" | "pan" | "pinch",
    x0: 0,
    y0: 0,
    t0: 0,
    zx0: 0,
    zy0: 0,
    d0: 1,
    z0: 1,
    mx0: 0,
    my0: 0,
    trail: [] as { t: number; x: number; y: number }[],
    lastTap: 0,
  });

  const maxPan = () => ({ x: ((zs.get() - 1) * frame.iw) / 2, y: ((zs.get() - 1) * frame.ih) / 2 });

  const down = (e: RPointerEvent<HTMLDivElement>) => {
    if (closing.current) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    pointers.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
    const s = g.current;
    if (pointers.current.size === 1) {
      Object.assign(s, { mode: "pending", x0: e.clientX, y0: e.clientY, t0: performance.now(), zx0: zx.get(), zy0: zy.get(), trail: [] });
    } else if (pointers.current.size === 2) {
      const [a, b] = [...pointers.current.values()];
      Object.assign(s, {
        mode: "pinch",
        d0: Math.max(10, Math.hypot(b.x - a.x, b.y - a.y)),
        z0: zs.get(),
        zx0: zx.get(),
        zy0: zy.get(),
        mx0: (a.x + b.x) / 2,
        my0: (a.y + b.y) / 2,
      });
      animate(fx, 0, spring);
      animate(fy, 0, spring);
    }
  };

  const move = (e: RPointerEvent<HTMLDivElement>) => {
    if (!pointers.current.has(e.pointerId)) return;
    pointers.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
    const s = g.current;
    const dx = e.clientX - s.x0;
    const dy = e.clientY - s.y0;
    s.trail.push({ t: performance.now(), x: e.clientX, y: e.clientY });
    if (s.trail.length > 12) s.trail.shift();
    if (s.mode === "pinch" && pointers.current.size >= 2) {
      const [a, b] = [...pointers.current.values()];
      const d = Math.hypot(b.x - a.x, b.y - a.y);
      zs.set(clamp((s.z0 * d) / s.d0, 0.85, 4));
      const m = maxPan();
      zx.set(clamp(s.zx0 + (a.x + b.x) / 2 - s.mx0, -m.x - 20, m.x + 20));
      zy.set(clamp(s.zy0 + (a.y + b.y) / 2 - s.my0, -m.y - 20, m.y + 20));
      return;
    }
    if (s.mode === "pending" && Math.hypot(dx, dy) > 8) {
      if (zs.get() > 1.02) s.mode = "pan";
      else if (Math.abs(dx) > Math.abs(dy)) s.mode = "swipe";
      else s.mode = dy > 0 ? "dismiss" : "swipe";
    }
    if (s.mode === "pan") {
      const m = maxPan();
      zx.set(clamp(s.zx0 + dx, -m.x, m.x));
      zy.set(clamp(s.zy0 + dy, -m.y, m.y));
    } else if (s.mode === "swipe") {
      const edge = (dx > 0 && index === 0) || (dx < 0 && index === n - 1);
      fx.set(edge ? dx * 0.3 : dx);
      if (!calm) fr.set(dx * 0.012);
    } else if (s.mode === "dismiss") {
      const d = Math.max(0, dy);
      fy.set(d);
      fx.set(dx * 0.4);
      if (!calm) {
        fs.set(1 - Math.min(0.25, d / vp.h / 1.6));
        fr.set(dx * 0.01);
      }
      veil.set(1 - Math.min(0.7, d / (vp.h * 0.7)));
    }
  };

  const up = (e: RPointerEvent<HTMLDivElement>) => {
    if (!pointers.current.has(e.pointerId)) return;
    pointers.current.delete(e.pointerId);
    const s = g.current;
    if (pointers.current.size === 1 && s.mode === "pinch") {
      const [p] = [...pointers.current.values()];
      Object.assign(s, { mode: zs.get() > 1.02 ? "pan" : "none", x0: p.x, y0: p.y, zx0: zx.get(), zy0: zy.get() });
      return;
    }
    if (pointers.current.size > 0) return;
    const now = performance.now();
    const recent = s.trail.filter((q) => now - q.t < 100);
    const span = recent.length > 1 ? Math.max(0.016, (recent[recent.length - 1].t - recent[0].t) / 1000) : 1;
    const vx = recent.length > 1 ? (recent[recent.length - 1].x - recent[0].x) / span : 0;
    const vy = recent.length > 1 ? (recent[recent.length - 1].y - recent[0].y) / span : 0;
    const dx = e.clientX - s.x0;
    const dy = e.clientY - s.y0;

    if (s.mode === "pinch" || s.mode === "pan") {
      if (zs.get() < 1.05) resetZoom();
    } else if (s.mode === "swipe") {
      if (dx < -70 || vx < -550) go(1);
      else if (dx > 70 || vx > 550) go(-1);
      else {
        animate(fx, 0, spring);
        animate(fr, 0, spring);
      }
    } else if (s.mode === "dismiss") {
      if (dy > 110 || vy > 700) close();
      else {
        animate(fx, 0, spring);
        animate(fy, 0, spring);
        animate(fs, 1, spring);
        animate(fr, 0, spring);
        animate(veil, 1, { duration: 0.2 });
      }
    } else if (s.mode === "pending" && now - s.t0 < 300) {
      // toque duplo: aproxima no ponto tocado (ou volta ao normal)
      if (now - s.lastTap < 320) {
        s.lastTap = 0;
        if (zs.get() > 1.05) resetZoom();
        else {
          const r = (e.currentTarget as HTMLElement).getBoundingClientRect();
          const px = e.clientX - (r.left + r.width / 2);
          const py = e.clientY - (r.top + r.height / 2);
          const z = 2.5;
          animate(zs, z, spring);
          const m = { x: ((z - 1) * frame.iw) / 2, y: ((z - 1) * frame.ih) / 2 };
          animate(zx, clamp(-px * (z - 1), -m.x, m.x), spring);
          animate(zy, clamp(-py * (z - 1), -m.y, m.y), spring);
        }
      } else s.lastTap = now;
    }
    s.mode = "none";
  };

  const onWheel = (e: React.WheelEvent) => {
    const z = clamp(zs.get() * Math.exp(-e.deltaY * (e.ctrlKey ? 0.01 : 0.0018)), 1, 4);
    zs.set(z);
    const m = maxPan();
    zx.set(clamp(zx.get(), -m.x, m.x));
    zy.set(clamp(zy.get(), -m.y, m.y));
  };

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.stopPropagation();
        close();
      } else if (e.key === "ArrowRight") go(1);
      else if (e.key === "ArrowLeft") go(-1);
      else if (e.key === "+" || e.key === "=") animate(zs, clamp(zs.get() * 1.4, 1, 4), spring);
      else if (e.key === "-") {
        const z = clamp(zs.get() / 1.4, 1, 4);
        if (z < 1.05) resetZoom();
        else animate(zs, z, spring);
      } else if (e.key === "Tab") {
        const items = rootRef.current?.querySelectorAll<HTMLElement>("button:not([disabled])");
        if (!items?.length) return;
        const first = items[0];
        const last = items[items.length - 1];
        if (e.shiftKey && document.activeElement === first) {
          e.preventDefault();
          last.focus();
        } else if (!e.shiftKey && document.activeElement === last) {
          e.preventDefault();
          first.focus();
        }
      } else return;
      e.preventDefault();
    };
    document.addEventListener("keydown", onKey, true);
    return () => document.removeEventListener("keydown", onKey, true);
  }, [close, go, resetZoom, zs]);

  return (
    <div ref={rootRef} className="lightbox" role="dialog" aria-modal="true" aria-label={`Foto ${index + 1} de ${n}, ampliada`}>
      <motion.div className="lightbox-veil" style={{ opacity: veil }} onClick={close} />
      <motion.div
        className="lightbox-frame"
        style={{ x: fx, y: fy, rotate: fr, scale: fs, width: frame.w, height: frame.h, left: vp.w / 2 - frame.w / 2, top: cy - frame.h / 2, opacity: calm ? veil : 1 }}
        onPointerDown={down}
        onPointerMove={move}
        onPointerUp={up}
        onPointerCancel={up}
        onWheel={onWheel}
      >
        <div className="pol-shadow-soft lightbox-shadow" />
        <div className="pol-paper" style={{ width: frame.w, height: frame.h, padding: `${frame.top}px ${frame.side}px ${frame.bottom}px` }}>
          <div className="pol-window" style={{ width: frame.iw, height: frame.ih }}>
            {photo.url ? (
              <motion.img
                key={photo.id}
                className="pol-img lightbox-img"
                src={photo.url}
                alt={`Nossa foto ${index + 1} de ${n}`}
                draggable={false}
                style={{ scale: zs, x: zx, y: zy }}
              />
            ) : (
              <span className="pol-film" aria-hidden="true" />
            )}
          </div>
        </div>
      </motion.div>
      <motion.div className="lightbox-ui" style={{ opacity: uiOpacity }}>
        <button ref={closeRef} type="button" className="lightbox-close" onClick={close}>
          <svg viewBox="0 0 16 16" aria-hidden="true">
            <path d="M3.4,3.2 C6,6 9.6,9.8 12.7,12.8 M12.6,3.3 C9.8,6.1 6.3,9.6 3.3,12.7" stroke="currentColor" strokeWidth="1.4" fill="none" strokeLinecap="round" />
          </svg>
          Voltar à mesa
        </button>
        {n > 1 && (
          <div className="lightbox-nav">
            <button type="button" className="lightbox-arrow" onClick={() => go(-1)} disabled={index === 0} aria-label="Foto anterior">
              <svg viewBox="0 0 24 24" aria-hidden="true">
                <path d="M14.6,5.4 C12,8 10,10 8.4,12 C10.2,14.2 12.2,16.2 14.8,18.6" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" />
              </svg>
            </button>
            <span className="lightbox-count" aria-live="polite">
              {index + 1} de {n}
            </span>
            <button type="button" className="lightbox-arrow" onClick={() => go(1)} disabled={index === n - 1} aria-label="Próxima foto">
              <svg viewBox="0 0 24 24" aria-hidden="true">
                <path d="M9.4,5.4 C12,8 14,10 15.6,12 C13.8,14.2 11.8,16.2 9.2,18.6" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" />
              </svg>
            </button>
          </div>
        )}
      </motion.div>
    </div>
  );
}
