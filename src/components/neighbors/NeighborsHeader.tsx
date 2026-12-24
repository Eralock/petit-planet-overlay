import { Compass, Flower2, Gift, Sparkles } from "lucide-react";

export type NeighborsSubView = "neighbors" | "zones";

interface NeighborsHeaderProps {
  activeView: NeighborsSubView;
  onChangeView: (view: NeighborsSubView) => void;
  neighborsCount: number;
  birthdaysTodayCount: number;
  zonesCount: number;
}

export function NeighborsHeader({
  activeView,
  onChangeView,
  neighborsCount,
  birthdaysTodayCount,
  zonesCount,
}: NeighborsHeaderProps) {
  const isNeighbors = activeView === "neighbors";

  return (
    <header
      className={[
        "relative min-h-[116px] overflow-hidden rounded-[var(--radius-card)] border border-border-subtle bg-gradient-to-br p-4 transition-colors duration-200",
        isNeighbors
          ? "from-plum/18 via-surface-card to-ink-deep/80"
          : "from-stellar/18 via-surface-card to-ink-deep/80",
      ].join(" ")}
    >
      {/* Décor SVG thématique subtil */}
      <div
        key={activeView}
        className="compendium-fade-in pointer-events-none absolute inset-0 overflow-hidden"
        aria-hidden="true"
      >
        {isNeighbors ? <PlumLanternArtwork /> : <StellarCompassArtwork />}
      </div>

      {/* Voile de lisibilité côté texte */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 bg-gradient-to-r from-ink-deep/85 via-ink-deep/50 to-transparent"
      />

      <div className="relative z-10 flex flex-wrap items-center justify-between gap-3">
        <div className="min-w-0">
          <div className="flex items-center gap-2">
            {isNeighbors ? (
              <Flower2 className="h-4 w-4 text-plum" />
            ) : (
              <Compass className="h-4 w-4 text-stellar" />
            )}
            <span
              className={[
                "font-mono text-[10px] uppercase tracking-[0.18em]",
                isNeighbors ? "text-plum/90" : "text-stellar/90",
              ].join(" ")}
            >
              {isNeighbors
                ? "Fleurs de prunier & lanterne"
                : "Boussole stellaire"}
            </span>
          </div>

          <h2 className="mt-1 font-display text-xl font-semibold tracking-wide text-parchment">
            {isNeighbors ? "Voisins & Affinités" : "Zones & Îlots Starsea"}
          </h2>

          <p className="mt-0.5 text-xs text-parchment-soft">
            {isNeighbors
              ? `${neighborsCount} habitant${neighborsCount > 1 ? "s" : ""} recensé${neighborsCount > 1 ? "s" : ""} — anniversaires locaux & cadeaux favoris`
              : `${zonesCount} secteur${zonesCount > 1 ? "s" : ""} & îlots — faune, plantes et minerais liés`}
          </p>
        </div>

        <div className="flex flex-col items-end gap-2">
          {/* Switch de vue */}
          <div
            role="tablist"
            aria-label="Vue Voisins et Zones"
            className="inline-flex rounded-lg border border-border-subtle bg-ink-deep/75 p-0.5"
          >
            <button
              type="button"
              role="tab"
              aria-selected={isNeighbors}
              onClick={() => onChangeView("neighbors")}
              className={[
                "flex cursor-pointer items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-medium transition-colors",
                isNeighbors
                  ? "bg-plum/25 text-plum shadow-xs"
                  : "text-parchment-muted hover:text-parchment",
              ].join(" ")}
            >
              <Flower2 className="h-3.5 w-3.5" />
              <span>Voisins</span>
              <span className="font-mono text-[10px] opacity-80">
                {neighborsCount}
              </span>
            </button>

            <button
              type="button"
              role="tab"
              aria-selected={!isNeighbors}
              onClick={() => onChangeView("zones")}
              className={[
                "flex cursor-pointer items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-medium transition-colors",
                !isNeighbors
                  ? "bg-stellar/25 text-stellar shadow-xs"
                  : "text-parchment-muted hover:text-parchment",
              ].join(" ")}
            >
              <Compass className="h-3.5 w-3.5" />
              <span>Zones & Îlots</span>
              <span className="font-mono text-[10px] opacity-80">
                {zonesCount}
              </span>
            </button>
          </div>

          {isNeighbors && birthdaysTodayCount > 0 && (
            <span className="inline-flex items-center gap-1 rounded-full border border-plum/55 bg-plum/15 px-2.5 py-0.5 text-[11px] font-medium text-plum">
              <Gift className="h-3 w-3" />
              {birthdaysTodayCount} anniversaire
              {birthdaysTodayCount > 1 ? "s" : ""} aujourd'hui
            </span>
          )}

          {!isNeighbors && (
            <span className="inline-flex items-center gap-1 rounded-full border border-stellar/40 bg-stellar/10 px-2.5 py-0.5 text-[11px] text-stellar">
              <Sparkles className="h-3 w-3" />
              Clic carte pour explorer ou centrer
            </span>
          )}
        </div>
      </div>
    </header>
  );
}

function PlumLanternArtwork() {
  return (
    <svg
      viewBox="0 0 600 140"
      className="h-full w-full opacity-45"
      preserveAspectRatio="xMaxYMid slice"
    >
      {/* Branche de prunier */}
      <path
        d="M360,12 C425,28 470,42 590,26 M450,33 C475,52 500,68 535,78"
        fill="none"
        stroke="rgba(226,143,136,0.38)"
        strokeWidth="2"
        strokeLinecap="round"
      />
      {/* Fleurs de prunier */}
      {[
        [415, 22, 7],
        [462, 34, 9],
        [515, 30, 6],
        [492, 61, 7],
        [538, 76, 8],
      ].map(([cx, cy, r], idx) => (
        <g key={idx} transform={`translate(${cx} ${cy})`}>
          <circle r={r} fill="rgba(226,143,136,0.22)" />
          <circle r={r * 0.38} fill="rgba(216,180,106,0.45)" />
        </g>
      ))}
      {/* Lanterne suspendue */}
      <g transform="translate(552 30)">
        <line
          x1="0"
          y1="0"
          x2="0"
          y2="16"
          stroke="rgba(216,180,106,0.5)"
          strokeWidth="1.5"
        />
        <rect
          x="-11"
          y="16"
          width="22"
          height="32"
          rx="9"
          fill="rgba(226,143,136,0.18)"
          stroke="rgba(216,180,106,0.5)"
          strokeWidth="1.2"
        />
        <line
          x1="0"
          y1="48"
          x2="0"
          y2="60"
          stroke="rgba(216,180,106,0.45)"
          strokeWidth="1.2"
        />
      </g>
    </svg>
  );
}

function StellarCompassArtwork() {
  return (
    <svg
      viewBox="0 0 600 140"
      className="h-full w-full opacity-45"
      preserveAspectRatio="xMaxYMid slice"
    >
      <g transform="translate(520 70)">
        <circle
          r="52"
          fill="none"
          stroke="rgba(216,180,106,0.28)"
          strokeWidth="1"
          strokeDasharray="4 4"
        />
        <circle
          r="34"
          fill="none"
          stroke="rgba(216,180,106,0.35)"
          strokeWidth="1.2"
        />
        <path
          d="M0,-44 L7,-7 L44,0 L7,7 L0,44 L-7,7 L-44,0 L-7,-7 Z"
          fill="rgba(216,180,106,0.16)"
          stroke="rgba(216,180,106,0.5)"
          strokeWidth="1"
        />
        <circle r="4" fill="rgba(216,180,106,0.65)" />
      </g>
      <circle cx="430" cy="30" r="2" fill="rgba(216,180,106,0.55)" />
      <circle cx="452" cy="108" r="1.5" fill="rgba(216,180,106,0.45)" />
      <circle cx="395" cy="82" r="1.5" fill="rgba(123,163,130,0.45)" />
    </svg>
  );
}
