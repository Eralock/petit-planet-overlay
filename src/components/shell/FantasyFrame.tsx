import type { WindowMode, WindowPhase } from "../../theme/navigation";
import type { UiThemeId } from "../../theme/themes";

interface FantasyFrameProps {
  mode: WindowMode;
  windowPhase: WindowPhase;
  expandOpen: boolean;
  theme: UiThemeId;
  oracleMode?: boolean;
}

function FrameSparkle({
  className,
  size = 12,
}: {
  className: string;
  size?: number;
}) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 20 20"
      fill="none"
      aria-hidden="true"
      className={[
        "halloween-star-twinkle pointer-events-none absolute drop-shadow-[0_0_6px_rgba(255,228,148,0.85)]",
        className,
      ].join(" ")}
    >
      <path
        d="M10 1L12.1 7.9L19 10L12.1 12.1L10 19L7.9 12.1L1 10L7.9 7.9L10 1Z"
        fill="#FCE39C"
      />
    </svg>
  );
}

export function FantasyFrame({
  mode,
  windowPhase,
  expandOpen,
  theme,
  oracleMode = false,
}: FantasyFrameProps) {
  const isExpandedVisible =
    windowPhase === "expanded" || (windowPhase === "expanding" && expandOpen);

  if (theme === "summer") {
    if (mode === "dock") {
      return (
        <div
          aria-hidden="true"
          className="overlay-frame-dock pointer-events-none absolute inset-0 z-30 overflow-visible select-none"
        >
          <img
            src="/theme/summer/coastal-top-right.png"
            alt=""
            draggable={false}
            className="absolute -top-[10px] -right-[24px] h-auto w-[54px] object-contain drop-shadow-[0_4px_10px_rgba(10,28,34,0.34)]"
          />
          <img
            src="/theme/summer/coastal-bottom-left.png"
            alt=""
            draggable={false}
            className="absolute -bottom-[10px] -left-[22px] h-auto w-[54px] object-contain drop-shadow-[0_4px_10px_rgba(10,28,34,0.34)]"
          />
        </div>
      );
    }

    return (
      <div
        aria-hidden="true"
        data-ornaments-visible={isExpandedVisible ? "true" : "false"}
        className="overlay-frame-ornaments pointer-events-none absolute inset-0 z-30 overflow-visible select-none"
      >
        {oracleMode && (
          <div className="absolute inset-0 rounded-[16px] ring-1 ring-[#F0C65B]/50" />
        )}

        {/* Composition verticale gauche : collée au cadre doré gauche (~28px par-dessus la bordure), zéro coupe */}
        <img
          src="/theme/summer/coastal-left.png"
          alt=""
          draggable={false}
          className="absolute top-[74px] right-[calc(100%-28px)] h-[456px] w-auto object-contain object-right drop-shadow-[0_6px_14px_rgba(10,28,34,0.36)]"
        />

        {/* Coin haut-droit : coquille & hibiscus collés sur l'angle supérieur droit, zéro coupe */}
        <img
          src="/theme/summer/coastal-top-right.png"
          alt=""
          draggable={false}
          className="absolute -top-[20px] -right-[42px] h-auto w-[114px] object-contain drop-shadow-[0_5px_12px_rgba(10,28,34,0.34)]"
        />

        {/* Coin bas-gauche : coquillage, perle et vague collés sur l'angle bas-gauche */}
        <img
          src="/theme/summer/coastal-bottom-left.png"
          alt=""
          draggable={false}
          className="absolute -bottom-[18px] -left-[16px] h-auto w-[132px] object-contain drop-shadow-[0_5px_12px_rgba(10,28,34,0.34)]"
        />

        {/* Coin bas-droit : vague, palme et hibiscus collés sur le bord et l'angle bas-droit */}
        <img
          src="/theme/summer/coastal-bottom-right.png"
          alt=""
          draggable={false}
          className="absolute -right-[40px] -bottom-[18px] h-auto w-[108px] object-contain drop-shadow-[0_5px_12px_rgba(10,28,34,0.34)]"
        />
      </div>
    );
  }

  if (theme === "halloween") {
    if (mode === "dock") {
      return (
        <div
          aria-hidden="true"
          className="overlay-frame-dock pointer-events-none absolute inset-0 z-30 overflow-visible select-none"
        >
          {/* Lanterne fixée à l'EXTÉRIEUR droit du dock (0 recouvrement sur ×) */}
          <img
            src="/theme/halloween/lantern-top-right.png"
            alt=""
            draggable={false}
            className="absolute top-[2px] left-[calc(100%-3px)] h-auto w-[50px] object-contain drop-shadow-[0_0_12px_rgba(245,198,96,0.42)]"
          />

          {/* Duo citrouilles lumineuses à l'extérieur bas-gauche du dock */}
          <img
            src="/theme/halloween/pumpkin-left.png"
            alt=""
            draggable={false}
            className="absolute -bottom-[9px] -left-[32px] h-auto w-[46px] object-contain drop-shadow-[0_3px_10px_rgba(245,148,48,0.45)]"
          />

          <FrameSparkle size={10} className="-top-1.5 -left-2" />
        </div>
      );
    }

    return (
      <div
        aria-hidden="true"
        data-ornaments-visible={isExpandedVisible ? "true" : "false"}
        className="overlay-frame-ornaments pointer-events-none absolute inset-0 z-30 overflow-visible select-none"
      >
        {oracleMode && (
          <div className="absolute inset-0 rounded-[16px] ring-1 ring-[#F0C258]/50" />
        )}

        {/* Lanterne en laiton suspendue à l'EXTÉRIEUR droit (0 recouvrement sur ×) */}
        <img
          src="/theme/halloween/lantern-top-right.png"
          alt=""
          draggable={false}
          className="absolute top-[6px] left-[calc(100%-4px)] h-auto w-[124px] object-contain drop-shadow-[0_0_16px_rgba(245,198,96,0.38)]"
        />

        {/* Liane d'automne verticale + fleurs de lune violettes le long du bord gauche extérieur */}
        <img
          src="/theme/halloween/vines-left.png"
          alt=""
          draggable={false}
          className="absolute -bottom-[18px] -left-[36px] h-auto w-[108px] object-contain object-left-bottom drop-shadow-[0_6px_14px_rgba(12,6,22,0.48)]"
        />

        {/* Citrouilles lumineuses Halloween nichées au coin bas-gauche extérieur */}
        <img
          src="/theme/halloween/pumpkin-left.png"
          alt=""
          draggable={false}
          className="absolute -bottom-[24px] -left-[36px] z-10 h-auto w-[74px] object-contain drop-shadow-[0_4px_14px_rgba(245,148,48,0.48)]"
        />

        {/* Coin bas-droit : fleur de lune violette + feuilles d'automne */}
        <img
          src="/theme/halloween/vines-bottom-right.png"
          alt=""
          draggable={false}
          className="absolute -right-[16px] -bottom-[18px] h-auto w-[102px] object-contain drop-shadow-[0_6px_14px_rgba(12,6,22,0.48)]"
        />

        {/* Citrouilles lumineuses Halloween nichées au coin bas-droit extérieur */}
        <img
          src="/theme/halloween/pumpkin-right.png"
          alt=""
          draggable={false}
          className="absolute -right-[56px] -bottom-[22px] z-10 h-auto w-[84px] object-contain drop-shadow-[0_4px_14px_rgba(245,148,48,0.48)]"
        />

        {/* Petites étoiles 4 branches lumineuses le long du cadre doré */}
        <FrameSparkle size={14} className="top-[24px] -left-[18px]" />
        <FrameSparkle size={10} className="top-[104px] -right-[16px]" />
        <FrameSparkle size={11} className="bottom-[110px] -left-[16px]" />
        <FrameSparkle size={13} className="bottom-[94px] -right-[16px]" />
        <FrameSparkle size={10} className="-bottom-[14px] left-[76px]" />
        <FrameSparkle size={12} className="-bottom-[16px] right-[74px]" />
      </div>
    );
  }

  // Thème Sakura & Bambou — Herbier
  if (mode === "dock") {
    return (
      <div
        aria-hidden="true"
        className="overlay-frame-dock pointer-events-none absolute inset-0 z-30 overflow-visible select-none"
      >
        <img
          src="/theme/sakura/sakura-top-right.png"
          alt=""
          draggable={false}
          className="absolute -top-3 -right-4 h-auto w-[58px] object-contain drop-shadow-[0_4px_10px_rgba(8,14,12,0.38)]"
        />
        <img
          src="/theme/sakura/sakura-bottom-left.png"
          alt=""
          draggable={false}
          className="absolute -bottom-3 -left-4 h-auto w-[54px] object-contain drop-shadow-[0_4px_10px_rgba(8,14,12,0.38)]"
        />
      </div>
    );
  }

  return (
    <div
      aria-hidden="true"
      data-ornaments-visible={isExpandedVisible ? "true" : "false"}
      className="overlay-frame-ornaments pointer-events-none absolute inset-0 z-30 overflow-visible select-none"
    >
      {oracleMode && (
        <div className="absolute inset-0 rounded-[16px] ring-1 ring-[#E8C057]/45" />
      )}

      {/* Bambou gauche débordant du cadre */}
      <img
        src="/theme/sakura/bamboo-left.png"
        alt=""
        draggable={false}
        className="absolute bottom-[34px] -left-[114px] h-[58%] w-auto object-contain drop-shadow-[0_6px_14px_rgba(8,14,12,0.35)]"
      />

      {/* Bouquet sakura haut-droit débordant */}
      <img
        src="/theme/sakura/sakura-top-right.png"
        alt=""
        draggable={false}
        className="absolute -top-[34px] -right-[44px] h-auto w-[124px] object-contain drop-shadow-[0_6px_14px_rgba(8,14,12,0.35)]"
      />

      {/* Bouquet sakura bas-gauche débordant */}
      <img
        src="/theme/sakura/sakura-bottom-left.png"
        alt=""
        draggable={false}
        className="absolute -bottom-[28px] -left-[38px] h-auto w-[142px] object-contain drop-shadow-[0_6px_14px_rgba(8,14,12,0.35)]"
      />

      {/* Touffe bambou bas-droit débordante */}
      <img
        src="/theme/sakura/bamboo-bottom-right.png"
        alt=""
        draggable={false}
        className="absolute -right-[26px] -bottom-[14px] h-auto w-[94px] object-contain drop-shadow-[0_6px_14px_rgba(8,14,12,0.35)]"
      />
    </div>
  );
}
