import type { WindowMode } from "../../theme/navigation";

interface FantasyFrameProps {
  mode: WindowMode;
  oracleMode?: boolean;
}

export function FantasyFrame({ mode, oracleMode = false }: FantasyFrameProps) {
  if (mode === "dock") {
    return (
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 z-30 overflow-visible select-none"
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
      className="pointer-events-none absolute inset-0 z-30 overflow-visible select-none"
    >
      {/* Lueur stellaire très subtile si Oracle actif */}
      {oracleMode && (
        <div className="absolute inset-0 rounded-[16px] ring-1 ring-[#E8C057]/45" />
      )}

      {/* Bambou gauche débordant du cadre (tiges centrées sur la bordure dorée gauche) */}
      <img
        src="/theme/sakura/bamboo-left.png"
        alt=""
        draggable={false}
        className="absolute bottom-[34px] -left-[104px] h-[58%] w-auto object-contain drop-shadow-[0_6px_14px_rgba(8,14,12,0.35)]"
      />

      {/* Bouquet sakura haut-droit débordant (laisse les boutons fenêtre dégagés) */}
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
