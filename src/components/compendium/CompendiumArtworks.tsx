import type { SVGProps } from "react";
import type { CompendiumCategory } from "../../theme/navigation";

type ArtworkProps = SVGProps<SVGSVGElement>;

const BASE_SVG_PROPS: ArtworkProps = {
  viewBox: "0 0 360 96",
  preserveAspectRatio: "xMaxYMid slice",
  "aria-hidden": "true",
  fill: "none",
  strokeLinecap: "round",
  strokeLinejoin: "round",
  strokeWidth: 1.4,
};

function mergeClasses(extra?: string) {
  return extra ? `pointer-events-none ${extra}` : "pointer-events-none";
}

/** Poissons : vagues céladon + canne à pêche bambou + branche sakura & pétales */
export function FishBannerArtwork({ className, ...props }: ArtworkProps) {
  return (
    <svg {...BASE_SVG_PROPS} {...props} className={mergeClasses(className)}>
      {/* Vagues céladon stylisées */}
      <g className="compendium-ripple">
        <path
          d="M0 78 Q38 62 76 74 T154 70 T232 76 T310 66 T360 72 L360 96 L0 96 Z"
          fill="#4A7864"
          fillOpacity={0.34}
          stroke="none"
        />
        <path
          d="M0 84 Q45 70 90 82 T180 78 T270 84 T360 76 L360 96 L0 96 Z"
          fill="#6EA28F"
          fillOpacity={0.28}
          stroke="none"
        />
        <path
          d="M0 78 Q38 62 76 74 T154 70 T232 76 T310 66 T360 72"
          stroke="#B9DFD0"
          strokeOpacity={0.42}
          strokeWidth={1.3}
        />
        <path
          d="M18 85 Q58 74 96 84 T176 81 T258 86 T342 78"
          stroke="#E4F4ED"
          strokeOpacity={0.3}
          strokeWidth={1}
        />
      </g>

      {/* Canne à pêche en bambou courbée + fil + hameçon */}
      <g className="compendium-float-slow">
        <path
          d="M270 94 C244 64 214 34 176 22"
          stroke="#C89E68"
          strokeOpacity={0.78}
          strokeWidth={2.2}
        />
        <path
          d="M254 76 l3 -3 M234 55 l3 -3 M212 37 l2.5 -3"
          stroke="#6E5231"
          strokeOpacity={0.85}
          strokeWidth={1.3}
        />
        <path
          d="M176 22 Q160 44 150 64"
          stroke="#F6F1E7"
          strokeOpacity={0.45}
          strokeWidth={1}
        />
        <path
          d="M150 64 c-2 5 2 9 6 6 c1.5 -1 1.5 -3 0 -4"
          stroke="#E3C178"
          strokeOpacity={0.75}
          strokeWidth={1.25}
        />
      </g>

      {/* Branche de sakura coin supérieur droit + pétales flottants */}
      <g>
        <path
          d="M360 12 C332 18 308 12 284 4 M328 15 C318 24 312 30 302 34"
          stroke="#8E6F5E"
          strokeOpacity={0.68}
          strokeWidth={1.4}
        />
        {[
          { cx: 344, cy: 14, r: 5.5 },
          { cx: 325, cy: 18, r: 4.5 },
          { cx: 306, cy: 12, r: 3.8 },
          { cx: 338, cy: 29, r: 4.2 },
        ].map((f, idx) => (
          <g key={idx} transform={`translate(${f.cx} ${f.cy})`}>
            {[0, 72, 144, 216, 288].map((a) => (
              <ellipse
                key={a}
                cx={0}
                cy={-f.r * 0.65}
                rx={f.r * 0.42}
                ry={f.r * 0.62}
                transform={`rotate(${a})`}
                fill="#F8C6D0"
                fillOpacity={0.88}
                stroke="#D67F91"
                strokeWidth={0.45}
              />
            ))}
            <circle cx={0} cy={0} r={f.r * 0.25} fill="#E3C178" />
          </g>
        ))}

        {/* Pétales dérivants sur l'eau */}
        <ellipse
          cx={218}
          cy={54}
          rx={3.6}
          ry={1.8}
          transform="rotate(-18 218 54)"
          fill="#F7C2CE"
          fillOpacity={0.8}
        />
        <ellipse
          cx={192}
          cy={64}
          rx={3}
          ry={1.5}
          transform="rotate(22 192 64)"
          fill="#FAD5DE"
          fillOpacity={0.75}
        />
        <ellipse
          cx={276}
          cy={42}
          rx={2.8}
          ry={1.4}
          transform="rotate(-32 276 42)"
          fill="#F7C2CE"
          fillOpacity={0.72}
        />
      </g>
    </svg>
  );
}

/** Insectes : feuillage bambou + filet à papillons */
export function BugBannerArtwork({ className, ...props }: ArtworkProps) {
  return (
    <svg {...BASE_SVG_PROPS} {...props} className={mergeClasses(className)}>
      <g className="compendium-sway">
        <line
          x1={248}
          y1={96}
          x2={252}
          y2={14}
          stroke="var(--color-bamboo)"
          strokeOpacity={0.26}
        />
        <line
          x1={276}
          y1={96}
          x2={272}
          y2={24}
          stroke="var(--color-celadon)"
          strokeOpacity={0.32}
        />
        <path
          d="M251 42 c-10-6-18-4-22 3 c8 3 16 1 22-3Z"
          stroke="var(--color-bamboo)"
          strokeOpacity={0.28}
          fill="var(--color-bamboo)"
          fillOpacity={0.08}
        />
        <path
          d="M273 56 c10-6 18-4 22 3 c-8 3-16 1-22-3Z"
          stroke="var(--color-bamboo)"
          strokeOpacity={0.26}
          fill="var(--color-bamboo)"
          fillOpacity={0.08}
        />
      </g>

      <g className="compendium-float-slow">
        <line
          x1={292}
          y1={88}
          x2={322}
          y2={42}
          stroke="var(--color-stellar)"
          strokeOpacity={0.36}
          strokeWidth={1.6}
        />
        <ellipse
          cx={330}
          cy={31}
          rx={14}
          ry={10}
          transform="rotate(-32 330 31)"
          stroke="var(--color-parchment)"
          strokeOpacity={0.32}
        />
        <path
          d="M320 26 c7 7 15 11 22 12"
          stroke="var(--color-parchment)"
          strokeOpacity={0.2}
        />
        <path
          d="M302 22 c3-4 7-4 8 0 c-3 2-5 2-8 0Z M302 22 c-3-4-7-4-8 0 c3 2 5 2 8 0Z"
          stroke="var(--color-plum)"
          strokeOpacity={0.42}
          fill="var(--color-plum)"
          fillOpacity={0.14}
        />
        <path
          d="M286 35 c2.5-3 5.5-3 6.5 0 c-2.5 1.5-4.5 1.5-6.5 0Z M286 35 c-2.5-3-5.5-3-6.5 0 c2.5 1.5 4.5 1.5 6.5 0Z"
          stroke="var(--color-stellar)"
          strokeOpacity={0.38}
        />
      </g>
    </svg>
  );
}

/** Côte : marée + coquillage */
export function ShoreBannerArtwork({ className, ...props }: ArtworkProps) {
  return (
    <svg {...BASE_SVG_PROPS} {...props} className={mergeClasses(className)}>
      <g className="compendium-ripple">
        <path
          d="M0 64 Q90 50 180 64 T360 64"
          stroke="var(--color-stellar)"
          strokeOpacity={0.22}
        />
        <path
          d="M0 78 Q90 66 180 78 T360 78"
          stroke="var(--color-bamboo)"
          strokeOpacity={0.2}
        />
      </g>

      <g className="compendium-float-slow">
        <path
          d="M312 60 c-14 0-22-9-22-20 c0-11 10-18 22-18 s22 7 22 18 c0 11-8 20-22 20Z"
          stroke="var(--color-parchment)"
          strokeOpacity={0.36}
          fill="var(--color-parchment)"
          fillOpacity={0.08}
        />
        <path
          d="M312 22 v38 M299 25 l8 34 M325 25 l-8 34"
          stroke="var(--color-stellar)"
          strokeOpacity={0.28}
        />
        <polygon
          points="266,46 269,53 277,53 271,58 273,65 266,61 259,65 261,58 255,53 263,53"
          stroke="var(--color-plum)"
          strokeOpacity={0.36}
          fill="var(--color-plum)"
          fillOpacity={0.12}
        />
      </g>
    </svg>
  );
}

/** Cultures : pousses + gouttes */
export function CropBannerArtwork({ className, ...props }: ArtworkProps) {
  return (
    <svg {...BASE_SVG_PROPS} {...props} className={mergeClasses(className)}>
      <path
        d="M210 82 Q265 72 355 82"
        stroke="var(--color-celadon)"
        strokeOpacity={0.28}
      />
      <path
        d="M235 90 Q290 81 358 90"
        stroke="var(--color-bamboo)"
        strokeOpacity={0.2}
      />

      <g className="compendium-sway">
        <path
          d="M268 78 V44 M268 62 c-10 0-16-6-17-14 c9-1 15 4 17 14Z M268 56 c10 0 16-6 17-14 c-9-1-15 4-17 14Z"
          stroke="var(--color-bamboo)"
          strokeOpacity={0.38}
          fill="var(--color-bamboo)"
          fillOpacity={0.1}
        />
        <path
          d="M318 80 V52 M318 66 c-8 0-13-5-14-12 c8-1 12 3 14 12Z M318 61 c8 0 13-5 14-12 c-8-1-12 3-14 12Z"
          stroke="var(--color-celadon)"
          strokeOpacity={0.42}
          fill="var(--color-celadon)"
          fillOpacity={0.12}
        />
      </g>

      <g className="compendium-float-slow">
        <path
          d="M292 22 c0 4.5 3 7.5 6 7.5 s6-3 6-7.5 c0-3.5-3-7-6-9.5 c-3 2.5-6 6-6 9.5Z"
          stroke="var(--color-stellar)"
          strokeOpacity={0.35}
          fill="var(--color-stellar)"
          fillOpacity={0.12}
        />
        <path
          d="M338 28 c0 3.2 2.2 5.4 4.4 5.4 s4.4-2.2 4.4-5.4 c0-2.5-2.2-5-4.4-6.8 c-2.2 1.8-4.4 4.3-4.4 6.8Z"
          stroke="var(--color-parchment)"
          strokeOpacity={0.3}
          fill="var(--color-parchment)"
          fillOpacity={0.1}
        />
      </g>
    </svg>
  );
}

/** Recettes & Objets : bol / théière + vapeur */
export function CraftBannerArtwork({ className, ...props }: ArtworkProps) {
  return (
    <svg {...BASE_SVG_PROPS} {...props} className={mergeClasses(className)}>
      <g className="compendium-steam">
        <path
          d="M290 42 c-4-7 4-11 0-18"
          stroke="var(--color-stellar)"
          strokeOpacity={0.36}
        />
        <path
          d="M304 40 c-4-7 4-12 0-19"
          stroke="var(--color-parchment)"
          strokeOpacity={0.3}
        />
        <path
          d="M318 42 c-4-7 4-11 0-18"
          stroke="var(--color-stellar)"
          strokeOpacity={0.32}
        />
      </g>

      <g>
        <path
          d="M276 52 h56 v12 a22 22 0 0 1-22 22 h-12 a22 22 0 0 1-22-22 V52Z"
          stroke="var(--color-parchment)"
          strokeOpacity={0.36}
          fill="var(--color-celadon)"
          fillOpacity={0.14}
        />
        <path
          d="M332 56 h8 a7 7 0 0 1 0 14 h-8"
          stroke="var(--color-parchment)"
          strokeOpacity={0.32}
        />
        <path
          d="M276 62 l-14-7"
          stroke="var(--color-stellar)"
          strokeOpacity={0.34}
        />
        <path
          d="M258 76 c-4-6-3-12 2-16 c4 5 4 11-2 16Z"
          stroke="var(--color-bamboo)"
          strokeOpacity={0.36}
          fill="var(--color-bamboo)"
          fillOpacity={0.12}
        />
      </g>
    </svg>
  );
}

export function CompendiumBannerArtwork({
  category,
  className,
}: {
  category: CompendiumCategory;
  className?: string;
}) {
  switch (category) {
    case "fish":
      return <FishBannerArtwork className={className} />;
    case "bug":
      return <BugBannerArtwork className={className} />;
    case "shore":
      return <ShoreBannerArtwork className={className} />;
    case "crop":
      return <CropBannerArtwork className={className} />;
    case "recipe":
    case "item":
      return <CraftBannerArtwork className={className} />;
  }
}
