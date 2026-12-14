import { memo, useCallback, useEffect, useRef, useState } from "react";
import { paint } from "../lib/paint.ts";

/**
 * Uma arte de aquarela pintada uma vez como imagem. Ocupa a caixa do elemento
 * pai (que precisa ter posição e tamanho). `pad` é a margem, em fração do
 * tamanho, para pigmento e pontas que transbordam da caixa. `scale` informa se
 * o pai é ampliado por transformação (para pintar na nitidez certa).
 */
export const Painted = memo(function Painted({
  svg,
  pad = 0,
  scale = 1,
  quality = 1,
  priority = false,
  onReady,
}: {
  svg: string;
  pad?: number;
  scale?: number;
  quality?: number;
  priority?: boolean;
  /** Avisado uma vez, quando a primeira pintura aparece. */
  onReady?: () => void;
}) {
  const ref = useRef<HTMLImageElement>(null);
  const [size, setSize] = useState<{ w: number; h: number } | null>(null);
  const [src, setSrc] = useState<string | null>(null);
  const readied = useRef(false);
  const ready = () => {
    if (!readied.current) {
      readied.current = true;
      onReady?.();
    }
  };

  useEffect(() => {
    const parent = ref.current?.parentElement;
    if (!parent) return;
    const measure = () => {
      const w = parent.offsetWidth * scale;
      const h = parent.offsetHeight * scale;
      if (!w || !h) return;
      // só repinta se ficou bem maior (girar o aparelho, abrir em tela maior)
      setSize((s) => (!s || w > s.w * 1.2 || h > s.h * 1.2 || Math.abs(w / h - s.w / s.h) > 0.08 ? { w, h } : s));
    };
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(parent);
    return () => ro.disconnect();
  }, [scale]);

  useEffect(() => {
    if (!size) return;
    let alive = true;
    paint(svg, size.w, size.h, { pad, quality, priority }).then((url) => alive && setSrc(url));
    return () => {
      alive = false;
    };
  }, [svg, size, pad, quality, priority]);

  const edge = `${-pad * 100}%`;
  const span = `${(1 + 2 * pad) * 100}%`;
  return (
    <img
      ref={ref}
      className="painted"
      src={src ?? undefined}
      alt=""
      aria-hidden="true"
      draggable={false}
      decoding="async"
      onLoad={ready}
      onError={ready}
      style={{ left: edge, top: edge, width: span, height: span, opacity: src ? 1 : 0 }}
    />
  );
});

/**
 * Para um grupo de camadas que só deve aparecer inteiro (a flor, a câmera):
 * `ready` vira verdadeiro quando `count` pinturas chegaram.
 */
export function usePaintGroup(count: number) {
  const seen = useRef(0);
  const [ready, setReady] = useState(false);
  // rede de segurança: nunca deixa a arte escondida para sempre
  useEffect(() => {
    const t = setTimeout(() => setReady(true), 6000);
    return () => clearTimeout(t);
  }, []);
  const onReady = useCallback(() => {
    seen.current += 1;
    if (seen.current >= count) setReady(true);
  }, [count]);
  return [ready, onReady] as const;
}