import type { CompendiumCategory, TabId } from "../../theme/navigation";

interface IconProps {
  className?: string;
}

/** Index : carnet d'herbier ouvert + feuille */
export function IndexIcon({ className = "h-4 w-4" }: IconProps) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.65"
      strokeLinecap="round"
      strokeLinejoin="round"
      className={className}
      aria-hidden="true"
    >
      <path d="M4.5 5.5C6.8 5 9.6 5.4 12 7c2.4-1.6 5.2-2 7.5-1.5v12.2c-2.3-.5-5.1-.1-7.5 1.3-2.4-1.4-5.2-1.8-7.5-1.3V5.5Z" />
      <path d="M12 7v12" />
      <path d="M15.2 10.6c1.6-.4 2.5.4 2.3 1.9-.2 1.2-1.3 2-2.7 1.8.1-1.4.2-2.7.4-3.7Z" />
    </svg>
  );
}

/** Voisins & Zones : lanterne douce + petite empreinte */
export function NeighborsIcon({ className = "h-4 w-4" }: IconProps) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.65"
      strokeLinecap="round"
      strokeLinejoin="round"
      className={className}
      aria-hidden="true"
    >
      <path d="M9 4.5h6" />
      <path d="M12 3v1.5" />
      <rect x="7.5" y="7" width="9" height="10.5" rx="3.2" />
      <path d="M9.5 17.5h5" />
      <path d="M12 10.2c.8 1 .8 2.4 0 3.3-.8-.9-.8-2.3 0-3.3Z" />
      <circle cx="18.2" cy="18.2" r="0.85" fill="currentColor" stroke="none" />
      <circle cx="19.8" cy="16.5" r="0.65" fill="currentColor" stroke="none" />
      <circle cx="16.6" cy="16.7" r="0.65" fill="currentColor" stroke="none" />
    </svg>
  );
}

/** Cartes : boussole stellaire */
export function MapCompassIcon({ className = "h-4 w-4" }: IconProps) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.6"
      strokeLinecap="round"
      strokeLinejoin="round"
      className={className}
      aria-hidden="true"
    >
      <circle cx="12" cy="12" r="8.2" />
      <path d="M12 5.4l1.5 5.1 5.1 1.5-5.1 1.5-1.5 5.1-1.5-5.1-5.1-1.5 5.1-1.5L12 5.4Z" />
      <circle cx="12" cy="12" r="1.1" fill="currentColor" stroke="none" />
    </svg>
  );
}

/** Bloc-Notes & Tâches : parchemin + plume bambou */
export function NotesQuillIcon({ className = "h-4 w-4" }: IconProps) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.65"
      strokeLinecap="round"
      strokeLinejoin="round"
      className={className}
      aria-hidden="true"
    >
      <path d="M6.5 4.5h9a2 2 0 0 1 2 2v11.2a2 2 0 0 1-2 2h-9a2 2 0 0 1-2-2V6.5a2 2 0 0 1 2-2Z" />
      <path d="M8.5 9h5" />
      <path d="M8.5 12.5h3.5" />
      <path d="M13.5 16.5l5.8-5.8c.7-.7.9-1.9.4-2.5-.6-.5-1.8-.3-2.5.4l-5.8 5.8-.7 2.8 2.8-.7Z" />
    </svg>
  );
}

/** IA : étoile stellaire */
export function StellarStarIcon({ className = "h-4 w-4" }: IconProps) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.65"
      strokeLinecap="round"
      strokeLinejoin="round"
      className={className}
      aria-hidden="true"
    >
      <path d="M12 3.5c.6 4.4 2.1 5.9 6.5 6.5-4.4.6-5.9 2.1-6.5 6.5-.6-4.4-2.1-5.9-6.5-6.5 4.4-.6 5.9-2.1 6.5-6.5Z" />
      <path d="M18.2 15.2c.3 1.5.9 2.1 2.4 2.4-1.5.3-2.1.9-2.4 2.4-.3-1.5-.9-2.1-2.4-2.4 1.5-.3 2.1-.9 2.4-2.4Z" />
      <circle cx="6.2" cy="6.2" r="0.9" fill="currentColor" stroke="none" />
    </svg>
  );
}

/** Sous-catégorie Index — Poissons : vague + canne à pêche */
export function FishMotifIcon({ className = "h-4 w-4" }: IconProps) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.6"
      strokeLinecap="round"
      strokeLinejoin="round"
      className={className}
      aria-hidden="true"
    >
      <path d="M4.5 16.2c3.5-6.8 8.3-10.7 13.8-11.4" />
      <path d="M18.3 4.8v6.8c0 1.2-.8 2-1.8 2-.9 0-1.6-.6-1.6-1.5" />
      <path d="M3.5 18.6c1.5-1.1 3-1.1 4.5 0s3 1.1 4.5 0 3-1.1 4.5 0 2.5.9 3.5.1" />
      <path d="M5.5 21.2c1.4-.8 2.8-.8 4.2 0s2.8.8 4.2 0 2.8-.8 4.2 0" />
    </svg>
  );
}

/** Sous-catégorie Index — Insectes : feuillage + filet */
export function InsectMotifIcon({ className = "h-4 w-4" }: IconProps) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.6"
      strokeLinecap="round"
      strokeLinejoin="round"
      className={className}
      aria-hidden="true"
    >
      <path d="M4.5 19.5L11 13" />
      <ellipse cx="14.6" cy="9.4" rx="4.6" ry="3.2" transform="rotate(-45 14.6 9.4)" />
      <path d="M11.6 9.8c2.6.8 4.4 2.5 5.4 4.8" />
      <path d="M4.5 9.2c1.2-2.6 3.5-3.8 6.2-3.4-.3 2.7-1.6 4.6-4.2 5.4" />
    </svg>
  );
}

/** Sous-catégorie Index — Côte : coquillage + marée */
export function CoastMotifIcon({ className = "h-4 w-4" }: IconProps) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.6"
      strokeLinecap="round"
      strokeLinejoin="round"
      className={className}
      aria-hidden="true"
    >
      <path d="M12 16.2c-4.4 0-7.2-2.8-7.2-6.2C4.8 6.8 8 4.5 12 4.5s7.2 2.3 7.2 5.5c0 3.4-2.8 6.2-7.2 6.2Z" />
      <path d="M12 4.5v11.7" />
      <path d="M8.5 5.4L10.8 16" />
      <path d="M15.5 5.4L13.2 16" />
      <path d="M4 19.8c1.6-.9 3.2-.9 4.8 0s3.2.9 4.8 0 3.2-.9 4.8 0" />
    </svg>
  );
}

/** Sous-catégorie Index — Cultures : pousses + gouttes */
export function CropMotifIcon({ className = "h-4 w-4" }: IconProps) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.6"
      strokeLinecap="round"
      strokeLinejoin="round"
      className={className}
      aria-hidden="true"
    >
      <path d="M12 19V10" />
      <path d="M12 14c-3.2 0-5.2-1.8-5.5-4.8 3-.3 5 1.4 5.5 4.8Z" />
      <path d="M12 12c3.2 0 5.2-1.8 5.5-4.8-3-.3-5 1.4-5.5 4.8Z" />
      <path d="M6.5 19.5h11" />
      <path d="M6.8 5.2c0 1 .7 1.6 1.4 1.6s1.4-.6 1.4-1.6c0-.8-.7-1.6-1.4-2.2-.7.6-1.4 1.4-1.4 2.2Z" />
    </svg>
  );
}

/** Sous-catégorie Index — Recettes : théière + vapeur */
export function RecipeMotifIcon({ className = "h-4 w-4" }: IconProps) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.6"
      strokeLinecap="round"
      strokeLinejoin="round"
      className={className}
      aria-hidden="true"
    >
      <path d="M6.5 12h9.5v3.5a4.5 4.5 0 0 1-4.5 4.5H11a4.5 4.5 0 0 1-4.5-4.5V12Z" />
      <path d="M16 13.2h1.8a1.8 1.8 0 0 1 0 3.6H16" />
      <path d="M6.5 13.5 4 11.8" />
      <path d="M9.5 8.8c0-1.1.9-1.6.9-2.8" />
      <path d="M13 8.8c0-1.1.9-1.6.9-2.8" />
    </svg>
  );
}

/** Sous-catégorie Index — Objets : bol artisanal + vapeur */
export function ItemMotifIcon({ className = "h-4 w-4" }: IconProps) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.6"
      strokeLinecap="round"
      strokeLinejoin="round"
      className={className}
      aria-hidden="true"
    >
      <path d="M4.5 12.5h15a7.5 7.5 0 0 1-15 0Z" />
      <path d="M9 19.5h6" />
      <path d="M9.5 9c0-1 .8-1.5.8-2.6" />
      <path d="M12.5 8.5c0-1 .8-1.5.8-2.6" />
      <path d="M15.5 9c0-1 .8-1.5.8-2.6" />
    </svg>
  );
}

export function TabIcon({
  tabId,
  className = "h-4 w-4",
}: {
  tabId: TabId;
  className?: string;
}) {
  switch (tabId) {
    case "compendium":
      return <IndexIcon className={className} />;
    case "neighbors":
      return <NeighborsIcon className={className} />;
    case "map":
      return <MapCompassIcon className={className} />;
    case "notes":
      return <NotesQuillIcon className={className} />;
    case "ai":
      return <StellarStarIcon className={className} />;
  }
}

export function CompendiumCategoryIcon({
  category,
  className = "h-4 w-4",
}: {
  category: CompendiumCategory;
  className?: string;
}) {
  switch (category) {
    case "fish":
      return <FishMotifIcon className={className} />;
    case "bug":
      return <InsectMotifIcon className={className} />;
    case "shore":
      return <CoastMotifIcon className={className} />;
    case "crop":
      return <CropMotifIcon className={className} />;
    case "recipe":
      return <RecipeMotifIcon className={className} />;
    case "item":
      return <ItemMotifIcon className={className} />;
  }
}
