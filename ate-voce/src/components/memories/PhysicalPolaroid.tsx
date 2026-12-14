import type { CSSProperties } from "react";
import type { Frame } from "../../memories/frame.ts";
import type { Photo } from "../../memories/vault.ts";

/**
 * O papel da foto instantânea. A textura, a espessura e o reflexo ficam só no
 * papel; a foto original é exibida intacta por cima, sem nenhum filtro ou camada.
 */
export function PolaroidPaper({
  photo,
  frame,
  total,
  eager = true,
  fluid,
}: {
  photo: Photo;
  frame: Frame;
  total: number;
  eager?: boolean;
  /** Ocupa 100% do contêiner (medidas proporcionais à largura). */
  fluid?: boolean;
}) {
  const pc = (v: number) => `${(v / frame.w) * 100}%`;
  const style: CSSProperties = fluid
    ? { width: "100%", height: "100%", padding: `${pc(frame.top)} ${pc(frame.side)} ${pc(frame.bottom)}` }
    : { width: frame.w, height: frame.h, padding: `${frame.top}px ${frame.side}px ${frame.bottom}px` };
  const windowStyle: CSSProperties = fluid ? { width: "100%", aspectRatio: `${frame.iw} / ${frame.ih}` } : { width: frame.iw, height: frame.ih };
  return (
    <div className="pol-paper" style={style}>
      <div className="pol-window" style={windowStyle}>
        {photo.url ? (
          <img
            className="pol-img"
            src={photo.url}
            alt={`Nossa foto ${photo.index + 1} de ${total}`}
            draggable={false}
            decoding="async"
            loading={eager ? "eager" : "lazy"}
          />
        ) : (
          <span className="pol-film" aria-hidden="true" />
        )}
      </div>
    </div>
  );
}
