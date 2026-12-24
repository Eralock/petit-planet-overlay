import { dbClient } from "../db/client";
import type { TabId } from "./navigation";

export type UiThemeId = "halloween" | "sakura";

export const DEFAULT_UI_THEME: UiThemeId = "halloween";
export const UI_THEME_SETTING_KEY = "ui.theme";
export const UI_THEME_STORAGE_KEY = "petit-planet:ui.theme";

export interface ThemeRibbonStyle {
  bg: string;
  text: string;
  activeGlow?: string;
  starColor?: string;
}

export interface UiThemeDefinition {
  id: UiThemeId;
  name: string;
  shortName: string;
  subtitle: string;
  badgeIcon: "moon" | "flower";
  swatches: readonly [string, string, string];
  bookmarkTopClass: string;
  bookmarkStitched: boolean;
  ribbons: Record<TabId, ThemeRibbonStyle>;
  assets: {
    basePath: string;
    bannerFish: string;
  };
  aiButton: {
    active: string;
    inactive: string;
    iconClass: string;
  };
  cardCheck: {
    collected: string;
    uncollected: string;
  };
}

export const UI_THEMES: Record<UiThemeId, UiThemeDefinition> = {
  halloween: {
    id: "halloween",
    name: "Halloween — Grimoire d'Automne",
    shortName: "Halloween",
    subtitle: "Grimoire d'Automne",
    badgeIcon: "moon",
    swatches: ["#291F34", "#DFA35E", "#C87436"],
    bookmarkTopClass: "top-[184px]",
    bookmarkStitched: true,
    ribbons: {
      compendium: {
        bg: "bg-gradient-to-b from-[#6D4E96] to-[#563B7A]",
        text: "text-[#FAF4FF]",
      },
      neighbors: {
        bg: "bg-gradient-to-b from-[#C87436] to-[#A85B25]",
        text: "text-[#FFF6EC]",
      },
      map: {
        bg: "bg-gradient-to-b from-[#B88B38] to-[#966E26]",
        text: "text-[#FFF9EC]",
      },
      notes: {
        bg: "bg-gradient-to-b from-[#3B7478] to-[#2B5A5E]",
        text: "text-[#EEFAFA]",
      },
      ai: {
        bg: "bg-gradient-to-b from-[#F2CF78] to-[#DBA949]",
        text: "text-[#2A1F14]",
        activeGlow: "drop-shadow-[0_0_12px_rgba(242,207,120,0.48)]",
        starColor: "text-[#2A1F14]",
      },
    },
    assets: {
      basePath: "/theme/halloween",
      bannerFish: "/theme/halloween/banner-fish-halloween.png",
    },
    aiButton: {
      active:
        "border-[#FFF4D1] bg-gradient-to-b from-[#F9DD92] to-[#E3AA4D] text-[#281C14] shadow-[0_0_18px_rgba(240,185,90,0.62)]",
      inactive:
        "border-[#FFF0C2]/90 bg-gradient-to-b from-[#F5D37E] to-[#DDA246] text-[#281C14] shadow-[0_0_16px_rgba(240,185,90,0.45)] hover:brightness-105",
      iconClass: "text-[#281C14]",
    },
    cardCheck: {
      collected: "bg-[#E6BD74] text-[#281D16] shadow-[0_1px_4px_rgba(14,9,22,0.45)]",
      uncollected:
        "border border-[#B098C2]/45 bg-transparent text-transparent hover:border-[#E6BD74]/80 hover:text-[#E6BD74]/80",
    },
  },
  sakura: {
    id: "sakura",
    name: "Sakura & Bambou — Herbier",
    shortName: "Sakura",
    subtitle: "Herbier & Bambou",
    badgeIcon: "flower",
    swatches: ["#273E3A", "#D4BC82", "#F1A7B7"],
    bookmarkTopClass: "top-[82px]",
    bookmarkStitched: false,
    ribbons: {
      compendium: {
        bg: "bg-gradient-to-b from-[#658F7D] to-[#4E7464]",
        text: "text-[#F7F3EA]",
      },
      neighbors: {
        bg: "bg-gradient-to-b from-[#A0506C] to-[#823C55]",
        text: "text-[#FBF2F5]",
      },
      map: {
        bg: "bg-gradient-to-b from-[#C69C53] to-[#A67E3D]",
        text: "text-[#FFF9EC]",
      },
      notes: {
        bg: "bg-gradient-to-b from-[#809874] to-[#657C5B]",
        text: "text-[#F6F4EC]",
      },
      ai: {
        bg: "bg-gradient-to-b from-[#EED69A] to-[#D8B870]",
        text: "text-[#2B2518]",
        activeGlow: "drop-shadow-[0_0_10px_rgba(238,214,154,0.42)]",
        starColor: "text-[#2B2518]",
      },
    },
    assets: {
      basePath: "/theme/sakura",
      bannerFish: "/theme/sakura/banner-fish-bg.png",
    },
    aiButton: {
      active:
        "border-[#FAF0C8] bg-gradient-to-b from-[#DFC078] to-[#B79348] text-[#221D12] shadow-[0_0_16px_rgba(227,193,120,0.55)]",
      inactive:
        "border-[#EED9A4]/85 bg-gradient-to-b from-[#C9AA67] to-[#9E8146] text-[#FFF9EC] shadow-[0_0_14px_rgba(227,193,120,0.35)] hover:brightness-110",
      iconClass: "text-current",
    },
    cardCheck: {
      collected: "bg-[#8ABFA6] text-[#1C302B] shadow-xs",
      uncollected:
        "border border-[#A4BCB4]/50 bg-transparent text-transparent hover:border-[#8ABFA6]/80 hover:text-[#8ABFA6]/80",
    },
  },
};

export const UI_THEME_LIST: readonly UiThemeDefinition[] = [
  UI_THEMES.halloween,
  UI_THEMES.sakura,
];

export function isUiThemeId(value: unknown): value is UiThemeId {
  return typeof value === "string" && value in UI_THEMES;
}

export function getUiTheme(id: UiThemeId): UiThemeDefinition {
  return UI_THEMES[id] ?? UI_THEMES[DEFAULT_UI_THEME];
}

export function getNextUiTheme(current: UiThemeId): UiThemeId {
  const index = UI_THEME_LIST.findIndex((t) => t.id === current);
  const next = UI_THEME_LIST[(index + 1) % UI_THEME_LIST.length];
  return next ? next.id : DEFAULT_UI_THEME;
}

export function readStoredUiThemeSync(): UiThemeId {
  try {
    const raw = window.localStorage.getItem(UI_THEME_STORAGE_KEY);
    if (isUiThemeId(raw)) {
      return raw;
    }
  } catch {
    // ignore storage errors
  }
  return DEFAULT_UI_THEME;
}

export async function loadSavedUiTheme(isTauri: boolean): Promise<UiThemeId> {
  if (isTauri) {
    try {
      const saved = await dbClient.getSetting(UI_THEME_SETTING_KEY);
      if (isUiThemeId(saved)) {
        return saved;
      }
    } catch {
      // fallback to localStorage
    }
  }
  return readStoredUiThemeSync();
}

export async function saveUiTheme(
  theme: UiThemeId,
  isTauri: boolean,
): Promise<void> {
  try {
    window.localStorage.setItem(UI_THEME_STORAGE_KEY, theme);
  } catch {
    // ignore storage errors
  }
  if (isTauri) {
    try {
      await dbClient.setSetting(UI_THEME_SETTING_KEY, theme);
    } catch {
      // ignore db error in preview
    }
  }
}
