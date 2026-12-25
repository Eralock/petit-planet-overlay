import { useRef, type KeyboardEvent } from "react";
import { TAB_DEFINITIONS, type TabId } from "../../theme/navigation";
import { getUiTheme, type UiThemeId } from "../../theme/themes";
import { StellarStarIcon } from "./BookmarkIcons";

interface BookmarkTabsProps {
  theme: UiThemeId;
  activeTab: TabId;
  visible?: boolean;
  onSelectTab: (tab: TabId) => void;
}

export function BookmarkTabs({
  theme,
  activeTab,
  visible = true,
  onSelectTab,
}: BookmarkTabsProps) {
  const tabRefs = useRef<Array<HTMLButtonElement | null>>([]);
  const themeDef = getUiTheme(theme);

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
      data-visible={visible ? "true" : "false"}
      className={[
        "overlay-bookmark-tabs absolute left-[calc(100%-2px)] z-20 flex flex-col gap-2 drop-shadow-[0_4px_10px_rgba(10,8,18,0.52)]",
        themeDef.bookmarkTopClass,
      ].join(" ")}
    >
      {TAB_DEFINITIONS.map((tab, index) => {
        const isActive = tab.id === activeTab;
        const style = themeDef.ribbons[tab.id];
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
              isActive
                ? "w-[106px]"
                : "w-[96px] opacity-94 hover:w-[102px] hover:opacity-100",
              style.activeGlow ?? "",
            ].join(" ")}
          >
            {/* Coutures pointillées (Halloween) ou filet continu (Sakura) */}
            <span
              aria-hidden="true"
              className={[
                "pointer-events-none absolute inset-x-0 inset-y-[3px] border-y",
                themeDef.bookmarkStitched
                  ? "border-dashed border-white/30"
                  : "border-white/25",
              ].join(" ")}
            />

            {isAi && (
              <StellarStarIcon
                className={[
                  "relative z-10 h-3 w-3 shrink-0",
                  style.starColor ?? "text-[#2A1F14]",
                ].join(" ")}
              />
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
