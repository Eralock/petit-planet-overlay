import { useRef, type KeyboardEvent } from "react";
import { TAB_DEFINITIONS, type TabId } from "../../theme/navigation";
import { StellarStarIcon } from "./BookmarkIcons";

interface BookmarkTabsProps {
  activeTab: TabId;
  onSelectTab: (tab: TabId) => void;
}

const RIBBON_STYLES: Record<
  TabId,
  { bg: string; text: string; activeGlow?: string }
> = {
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
  },
};

export function BookmarkTabs({ activeTab, onSelectTab }: BookmarkTabsProps) {
  const tabRefs = useRef<Array<HTMLButtonElement | null>>([]);

  const handleTabKeyDown = (
    event: KeyboardEvent<HTMLButtonElement>,
    index: number,
  ) => {
    const count = TAB_DEFINITIONS.length;
    let nextIndex: number | null = null;

    if (event.key === "ArrowDown") {
      nextIndex = (index + 1) % count;
    } else if (event.key === "ArrowUp") {
      nextIndex = (index - 1 + count) % count;
    } else if (event.key === "Home") {
      nextIndex = 0;
    } else if (event.key === "End") {
      nextIndex = count - 1;
    }

    if (nextIndex !== null) {
      event.preventDefault();
      const nextTab = TAB_DEFINITIONS[nextIndex];
      onSelectTab(nextTab.id);
      tabRefs.current[nextIndex]?.focus();
    }
  };

  return (
    <nav
      aria-label="Navigation par marque-pages"
      role="tablist"
      aria-orientation="vertical"
      className="absolute top-[82px] left-[calc(100%-2px)] z-20 flex flex-col gap-2 drop-shadow-[0_4px_8px_rgba(10,16,14,0.45)]"
    >
      {TAB_DEFINITIONS.map((tab, index) => {
        const isActive = tab.id === activeTab;
        const style = RIBBON_STYLES[tab.id];
        const isAi = tab.id === "ai";

        return (
          <button
            key={tab.id}
            ref={(el) => {
              tabRefs.current[index] = el;
            }}
            type="button"
            role="tab"
            id={`bookmark-tab-${tab.id}`}
            tabIndex={isActive ? 0 : -1}
            aria-selected={isActive}
            aria-controls={`panel-${tab.id}`}
            onClick={() => onSelectTab(tab.id)}
            onKeyDown={(e) => handleTabKeyDown(e, index)}
            className={[
              "bookmark-ribbon-right group relative flex h-[36px] cursor-pointer items-center gap-1 pr-3.5 pl-2.5 text-left transition-all duration-200",
              "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-stellar/85",
              style.bg,
              style.text,
              isActive ? "w-[112px]" : "w-[104px] opacity-92 hover:w-[108px] hover:opacity-100",
              style.activeGlow ?? "",
            ].join(" ")}
          >
            {/* Double filet interne du ruban */}
            <span
              aria-hidden="true"
              className="pointer-events-none absolute inset-x-0 inset-y-[3px] border-y border-white/25"
            />

            {isAi && (
              <StellarStarIcon className="relative z-10 h-3 w-3 shrink-0 text-[#2B2518]" />
            )}

            <span className="relative z-10 whitespace-nowrap font-display text-[13.5px] font-semibold tracking-[0.01em]">
              {tab.shortLabel}
            </span>
          </button>
        );
      })}
    </nav>
  );
}
