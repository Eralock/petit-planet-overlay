export type WindowMode = "dock" | "expanded";

export type WindowPhase = "dock" | "expanding" | "expanded" | "collapsing";

export type TabId = "compendium" | "neighbors" | "map" | "notes" | "ai";

export type CompendiumCategory =
  | "fish"
  | "bug"
  | "shore"
  | "crop"
  | "recipe"
  | "item";

export interface TabDefinition {
  id: TabId;
  label: string;
  shortLabel: string;
  subtitle: string;
  accent: "bamboo" | "plum" | "stellar" | "celadon";
  ribbonTone: string;
  activeRibbonTone: string;
}

export interface CompendiumCategoryMeta {
  id: CompendiumCategory;
  label: string;
  subtitle: string;
  motifLabel: string;
}

export const TAB_DEFINITIONS: readonly TabDefinition[] = [
  {
    id: "compendium",
    label: "Index",
    shortLabel: "Index",
    subtitle: "Herbier & faune recensée — poissons, insectes et trésors côtiers",
    accent: "bamboo",
    ribbonTone: "bg-[#355A4C]/78 text-parchment-soft border-[#8DBB99]/35",
    activeRibbonTone: "bg-[#4A7D69]/95 text-parchment border-[#A6D4B8]/85",
  },
  {
    id: "neighbors",
    label: "Voisins & Zones",
    shortLabel: "Voisins",
    subtitle: "Habitants, affinités, horaires et lieux de vie de la planète",
    accent: "plum",
    ribbonTone: "bg-[#6B364A]/78 text-parchment-soft border-[#F1A7B7]/35",
    activeRibbonTone: "bg-[#8D4560]/95 text-parchment border-[#F7C2CE]/85",
  },
  {
    id: "map",
    label: "Cartes",
    shortLabel: "Cartes",
    subtitle: "Repères botaniques, zones d'apparition et routes stellaires",
    accent: "stellar",
    ribbonTone: "bg-[#7F5F30]/78 text-parchment-soft border-[#E3C178]/35",
    activeRibbonTone: "bg-[#AE8442]/95 text-parchment border-[#F2D99B]/85",
  },
  {
    id: "notes",
    label: "Bloc-Notes & Tâches",
    shortLabel: "Notes",
    subtitle: "Carnets d'expédition, checklists quotidiennes et rappels",
    accent: "celadon",
    ribbonTone: "bg-[#465E46]/78 text-parchment-soft border-[#9DC09A]/35",
    activeRibbonTone: "bg-[#5D7B5A]/95 text-parchment border-[#B8D7B4]/85",
  },
  {
    id: "ai",
    label: "IA",
    shortLabel: "Oracle IA",
    subtitle: "Oracle stellaire — recherche naturelle, conseils et synthèses",
    accent: "stellar",
    ribbonTone: "bg-[#7D6A3B]/80 text-[#FBF2DC] border-[#E3C178]/45",
    activeRibbonTone: "bg-[#C7A75E]/95 text-[#17221E] border-[#FAF0C8]/90",
  },
] as const;

export const COMPENDIUM_CATEGORIES: readonly CompendiumCategoryMeta[] = [
  {
    id: "fish",
    label: "Poissons",
    subtitle: "Rivières, étangs & créneaux horaires",
    motifLabel: "Vague & canne à pêche",
  },
  {
    id: "bug",
    label: "Insectes",
    subtitle: "Clairières, floraisons & captures au filet",
    motifLabel: "Bambou & filet",
  },
  {
    id: "shore",
    label: "Côte",
    subtitle: "Marées basses, coquillages & rivages",
    motifLabel: "Marée & coquillage",
  },
  {
    id: "crop",
    label: "Cultures",
    subtitle: "Parcelles, saisons & cycles de récolte",
    motifLabel: "Pousses & gouttes",
  },
  {
    id: "recipe",
    label: "Recettes",
    subtitle: "Cuisine, infusions & ingrédients",
    motifLabel: "Théière & vapeur",
  },
  {
    id: "item",
    label: "Objets",
    subtitle: "Ressources, outils & créations",
    motifLabel: "Bol & vapeur",
  },
] as const;

export function getTabDefinition(id: TabId): TabDefinition {
  return TAB_DEFINITIONS.find((tab) => tab.id === id) ?? TAB_DEFINITIONS[0];
}
