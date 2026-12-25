import {
  Bug,
  Clock,
  CloudSun,
  Coins,
  Compass,
  Crosshair,
  Edit3,
  Fish,
  Flower2,
  ImagePlus,
  MapPin as MapPinIcon,
  Minus,
  Pickaxe,
  Plus,
  RotateCcw,
  Shell,
  Sparkles,
  Trash2,
  X,
} from "lucide-react";
import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type MouseEvent,
  type PointerEvent,
  type WheelEvent,
} from "react";
import type { Entry, MapPin, MapRecord } from "../../db/types";
import { CachedImage } from "../common/CachedImage";

export type PinCategoryId =
  | "fish"
  | "bug"
  | "shore"
  | "neighbor"
  | "resource"
  | "custom";

export interface PinCategoryMeta {
  id: PinCategoryId;
  label: string;
  colorClass: string;
  badgeClass: string;
  dotColor: string;
}

export const PIN_CATEGORIES: PinCategoryMeta[] = [
  {
    id: "fish",
    label: "Poisson",
    colorClass: "text-sky-300",
    badgeClass: "border-sky-400/45 bg-sky-500/18 text-sky-200",
    dotColor: "#7dd3fc",
  },
  {
    id: "bug",
    label: "Insecte",
    colorClass: "text-bamboo",
    badgeClass: "border-bamboo/50 bg-bamboo/20 text-bamboo",
    dotColor: "#7BA382",
  },
  {
    id: "shore",
    label: "Côte",
    colorClass: "text-teal-300",
    badgeClass: "border-teal-400/45 bg-teal-500/18 text-teal-200",
    dotColor: "#5eead4",
  },
  {
    id: "neighbor",
    label: "Voisin",
    colorClass: "text-plum",
    badgeClass: "border-plum/55 bg-plum/20 text-plum",
    dotColor: "#E28F88",
  },
  {
    id: "resource",
    label: "Ressource",
    colorClass: "text-amber-300",
    badgeClass: "border-amber-400/45 bg-amber-500/18 text-amber-200",
    dotColor: "#fcd34d",
  },
  {
    id: "custom",
    label: "Custom",
    colorClass: "text-stellar",
    badgeClass: "border-stellar/55 bg-stellar/20 text-stellar",
    dotColor: "#D8B46A",
  },
];

export function getPinCategoryMeta(category: string): PinCategoryMeta {
  return (
    PIN_CATEGORIES.find((c) => c.id === category) ??
    PIN_CATEGORIES[PIN_CATEGORIES.length - 1]
  );
}

export function PinCategoryIcon({
  category,
  className = "h-3.5 w-3.5",
}: {
  category: string;
  className?: string;
}) {
  switch (category) {
    case "fish":
      return <Fish className={className} />;
    case "bug":
      return <Bug className={className} />;
    case "shore":
      return <Shell className={className} />;
    case "neighbor":
      return <Flower2 className={className} />;
    case "resource":
      return <Pickaxe className={className} />;
    default:
      return <Sparkles className={className} />;
  }
}

export function clampUnit(value: number): number {
  if (!Number.isFinite(value)) return 0.5;
  return Math.min(1, Math.max(0, value));
}

interface ViewportTransform {
  x: number;
  y: number;
  scale: number;
}

interface MapCanvasProps {
  map: MapRecord;
  pins: MapPin[];
  visibleCategories: Set<PinCategoryId>;
  placePinMode: boolean;
  selectedPinId: string | null;
  linkedEntriesById: Map<string, Entry>;
  searchQuery: string;
  onSelectPin: (pinId: string | null) => void;
  onRequestPlacePin: (x: number, y: number) => void;
  onEditPin: (pin: MapPin) => void;
  onDeletePin: (pin: MapPin) => void;
  onOpenEditMap: () => void;
}

const MIN_SCALE = 0.6;
const MAX_SCALE = 5;
const DRAG_THRESHOLD_PX = 4;

export function MapCanvas({
  map,
  pins,
  visibleCategories,
  placePinMode,
  selectedPinId,
  linkedEntriesById,
  searchQuery,
  onSelectPin,
  onRequestPlacePin,
  onEditPin,
  onDeletePin,
  onOpenEditMap,
}: MapCanvasProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const surfaceRef = useRef<HTMLDivElement | null>(null);
  const imgRef = useRef<HTMLImageElement | null>(null);

  const [transform, setTransform] = useState<ViewportTransform>({
    x: 0,
    y: 0,
    scale: 1,
  });
  const [isDragging, setIsDragging] = useState(false);
  const [imageError, setImageError] = useState(false);
  const [cursorCoords, setCursorCoords] = useState<{
    x: number;
    y: number;
  } | null>(null);

  const dragStateRef = useRef<{
    pointerId: number;
    startX: number;
    startY: number;
    originX: number;
    originY: number;
    moved: boolean;
  } | null>(null);

  // Reset de la vue et nettoyage GPU de la texture précédente au changement de carte/image
  useEffect(() => {
    setTransform({ x: 0, y: 0, scale: 1 });
    setImageError(false);
    setCursorCoords(null);
    dragStateRef.current = null;
    setIsDragging(false);

    const imgEl = imgRef.current;
    return () => {
      if (imgEl) {
        imgEl.removeAttribute("src");
        imgEl.src = "";
      }
    };
  }, [map.id, map.imageSource]);

  const aspectRatio = useMemo(() => {
    const w = map.width > 0 ? map.width : 1024;
    const h = map.height > 0 ? map.height : 1024;
    return w / h;
  }, [map.width, map.height]);

  const filteredPins = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return pins.filter((pin) => {
      const cat = (PIN_CATEGORIES.some((c) => c.id === pin.category)
        ? pin.category
        : "custom") as PinCategoryId;
      if (!visibleCategories.has(cat)) return false;
      if (!q) return true;
      const linked = pin.entryId ? linkedEntriesById.get(pin.entryId) : null;
      return (
        pin.label.toLowerCase().includes(q) ||
        pin.notes.toLowerCase().includes(q) ||
        (linked?.nameFr.toLowerCase().includes(q) ?? false) ||
        (linked?.nameEn.toLowerCase().includes(q) ?? false)
      );
    });
  }, [pins, visibleCategories, searchQuery, linkedEntriesById]);

  const selectedPin = useMemo(
    () => filteredPins.find((p) => p.id === selectedPinId) ?? null,
    [filteredPins, selectedPinId],
  );

  const selectedEntry = useMemo(
    () =>
      selectedPin?.entryId
        ? (linkedEntriesById.get(selectedPin.entryId) ?? null)
        : null,
    [selectedPin, linkedEntriesById],
  );

  const clientToNormalized = useCallback(
    (clientX: number, clientY: number): { x: number; y: number } | null => {
      const surface = surfaceRef.current;
      if (!surface) return null;
      const rect = surface.getBoundingClientRect();
      if (rect.width <= 0 || rect.height <= 0) return null;
      const rawX = (clientX - rect.left) / rect.width;
      const rawY = (clientY - rect.top) / rect.height;
      return {
        x: clampUnit(rawX),
        y: clampUnit(rawY),
      };
    },
    [],
  );

  const zoomAt = useCallback((nextScaleRaw: number, clientX?: number, clientY?: number) => {
    const container = containerRef.current;
    setTransform((prev) => {
      const nextScale = Math.min(MAX_SCALE, Math.max(MIN_SCALE, nextScaleRaw));
      if (Math.abs(nextScale - prev.scale) < 0.001) return prev;
      if (!container || clientX === undefined || clientY === undefined) {
        return { ...prev, scale: nextScale };
      }
      const rect = container.getBoundingClientRect();
      const cx = clientX - rect.left - rect.width / 2;
      const cy = clientY - rect.top - rect.height / 2;
      const ratio = nextScale / prev.scale;
      return {
        scale: nextScale,
        x: cx - (cx - prev.x) * ratio,
        y: cy - (cy - prev.y) * ratio,
      };
    });
  }, []);

  const handleWheel = useCallback(
    (e: WheelEvent<HTMLDivElement>) => {
      e.preventDefault();
      const factor = e.deltaY < 0 ? 1.14 : 1 / 1.14;
      zoomAt(transform.scale * factor, e.clientX, e.clientY);
    },
    [transform.scale, zoomAt],
  );

  const handlePointerDown = useCallback(
    (e: PointerEvent<HTMLDivElement>) => {
      // Ignore les clics sur les contrôles ou marqueurs
      if ((e.target as HTMLElement).closest("[data-map-interactive='true']")) {
        return;
      }
      // Clic droit géré par onContextMenu
      if (e.button === 2) return;

      // En mode pose de repère, clic gauche pose directement
      if (placePinMode && e.button === 0) {
        const coords = clientToNormalized(e.clientX, e.clientY);
        if (coords) {
          onRequestPlacePin(coords.x, coords.y);
        }
        return;
      }

      if (e.button !== 0 && e.button !== 1) return;

      e.currentTarget.setPointerCapture(e.pointerId);
      dragStateRef.current = {
        pointerId: e.pointerId,
        startX: e.clientX,
        startY: e.clientY,
        originX: transform.x,
        originY: transform.y,
        moved: false,
      };
      setIsDragging(true);
    },
    [placePinMode, clientToNormalized, onRequestPlacePin, transform.x, transform.y],
  );

  const handlePointerMove = useCallback(
    (e: PointerEvent<HTMLDivElement>) => {
      const coords = clientToNormalized(e.clientX, e.clientY);
      setCursorCoords(coords);

      const drag = dragStateRef.current;
      if (!drag || drag.pointerId !== e.pointerId) return;

      const dx = e.clientX - drag.startX;
      const dy = e.clientY - drag.startY;
      if (!drag.moved && Math.hypot(dx, dy) > DRAG_THRESHOLD_PX) {
        drag.moved = true;
      }
      if (drag.moved) {
        setTransform((prev) => ({
          ...prev,
          x: drag.originX + dx,
          y: drag.originY + dy,
        }));
      }
    },
    [clientToNormalized],
  );

  const handlePointerUp = useCallback(
    (e: PointerEvent<HTMLDivElement>) => {
      const drag = dragStateRef.current;
      if (!drag || drag.pointerId !== e.pointerId) return;
      if (e.currentTarget.hasPointerCapture(e.pointerId)) {
        e.currentTarget.releasePointerCapture(e.pointerId);
      }
      if (!drag.moved) {
        onSelectPin(null);
      }
      dragStateRef.current = null;
      setIsDragging(false);
    },
    [onSelectPin],
  );

  const handleContextMenu = useCallback(
    (e: MouseEvent<HTMLDivElement>) => {
      e.preventDefault();
      if ((e.target as HTMLElement).closest("[data-map-interactive='true']")) {
        return;
      }
      const coords = clientToNormalized(e.clientX, e.clientY);
      if (coords) {
        onRequestPlacePin(coords.x, coords.y);
      }
    },
    [clientToNormalized, onRequestPlacePin],
  );

  const handleResetView = useCallback(() => {
    setTransform({ x: 0, y: 0, scale: 1 });
  }, []);

  const hasImage = Boolean(map.imageSource.trim()) && !imageError;

  return (
    <div
      ref={containerRef}
      onWheel={handleWheel}
      onPointerDown={handlePointerDown}
      onPointerMove={handlePointerMove}
      onPointerUp={handlePointerUp}
      onPointerCancel={handlePointerUp}
      onPointerLeave={() => setCursorCoords(null)}
      onContextMenu={handleContextMenu}
      className={[
        "relative flex h-full min-h-[340px] w-full flex-1 items-center justify-center overflow-hidden rounded-[var(--radius-card)] border border-border-subtle bg-ink-deep/85 select-none",
        placePinMode
          ? "cursor-crosshair"
          : isDragging
            ? "cursor-grabbing"
            : "cursor-grab",
      ].join(" ")}
    >
      {/* Grille de fond subtile hors-carte */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 opacity-20"
        style={{
          backgroundImage:
            "radial-gradient(rgba(216,180,106,0.28) 1px, transparent 1px)",
          backgroundSize: "20px 20px",
        }}
      />

      {/* Surface transformée (pan + zoom) */}
      <div
        style={{
          transform: `translate3d(${transform.x}px, ${transform.y}px, 0) scale(${transform.scale})`,
          transformOrigin: "center center",
          willChange: isDragging ? "transform" : "auto",
        }}
        className="relative flex items-center justify-center"
      >
        <div
          ref={surfaceRef}
          style={{
            aspectRatio: `${aspectRatio}`,
            width: aspectRatio >= 1 ? "min(620px, 78vw)" : "auto",
            height: aspectRatio < 1 ? "min(360px, 52vh)" : "auto",
            maxHeight: "360px",
          }}
          className="relative overflow-visible rounded-lg border border-stellar/35 bg-[var(--theme-ink-deep)] shadow-[0_14px_40px_rgba(0,0,0,0.5)]"
        >
          {hasImage ? (
            <CachedImage
              key={`${map.id}-${map.imageSource.slice(0, 32)}`}
              imgRef={imgRef}
              src={map.imageSource}
              alt={map.name}
              loading="eager"
              decoding="async"
              draggable={false}
              onError={() => setImageError(true)}
              className="pointer-events-none block h-full w-full rounded-lg object-contain"
              fallback={<ProceduralMapBackdrop mapName={map.name} />}
            />
          ) : (
            <ProceduralMapBackdrop mapName={map.name} />
          )}

          {/* Marqueurs */}
          {filteredPins.map((pin) => {
            const meta = getPinCategoryMeta(pin.category);
            const isSelected = pin.id === selectedPinId;
            const leftPct = `${clampUnit(pin.x) * 100}%`;
            const topPct = `${clampUnit(pin.y) * 100}%`;

            return (
              <button
                key={pin.id}
                type="button"
                data-map-interactive="true"
                onClick={(e) => {
                  e.stopPropagation();
                  onSelectPin(isSelected ? null : pin.id);
                }}
                onContextMenu={(e) => {
                  e.preventDefault();
                  e.stopPropagation();
                  onEditPin(pin);
                }}
                title={`${pin.label} (${meta.label})`}
                style={{
                  left: leftPct,
                  top: topPct,
                  transform: `translate(-50%, -100%) scale(${1 / transform.scale})`,
                  transformOrigin: "bottom center",
                }}
                className={[
                  "group absolute z-20 flex cursor-pointer flex-col items-center transition-transform duration-150 focus:outline-none",
                  isSelected ? "z-30" : "hover:z-30",
                ].join(" ")}
              >
                <span
                  className={[
                    "flex h-7 w-7 items-center justify-center rounded-full border shadow-md transition-all",
                    isSelected
                      ? "scale-115 border-parchment bg-ink-deep ring-2 ring-stellar/75"
                      : "border-ink-deep/80 bg-ink/90 group-hover:scale-110",
                  ].join(" ")}
                  style={{
                    color: meta.dotColor,
                    boxShadow: isSelected
                      ? `0 0 14px ${meta.dotColor}66`
                      : "0 3px 10px rgba(0,0,0,0.45)",
                  }}
                >
                  <PinCategoryIcon category={pin.category} className="h-3.5 w-3.5" />
                </span>
                <span
                  className="h-1.5 w-1.5 -mt-0.5 rotate-45 border-r border-b border-ink-deep/80 bg-ink/90"
                  aria-hidden="true"
                />
                <span
                  className={[
                    "mt-0.5 max-w-[120px] truncate rounded bg-ink-deep/90 px-1.5 py-0.5 text-[10px] font-medium text-parchment shadow-xs transition-opacity",
                    isSelected
                      ? "opacity-100 ring-1 ring-stellar/45"
                      : "opacity-0 group-hover:opacity-100",
                  ].join(" ")}
                >
                  {pin.label}
                </span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Invite discrète si aucune image locale n'est définie */}
      {!hasImage && (
        <div
          data-map-interactive="true"
          className="absolute top-3 left-3 z-20 flex items-center gap-2 rounded-lg border border-stellar/35 bg-ink-deep/88 px-2.5 py-1.5 text-[11px] text-parchment-soft backdrop-blur-md"
        >
          <ImagePlus className="h-3.5 w-3.5 text-stellar" />
          <span>Fond topographique par défaut</span>
          <button
            type="button"
            onClick={onOpenEditMap}
            className="cursor-pointer rounded border border-stellar/45 bg-stellar/15 px-2 py-0.5 text-[10px] font-medium text-stellar transition-colors hover:bg-stellar/25"
          >
            Importer une image
          </button>
        </div>
      )}

      {/* Indicateur mode pose */}
      {placePinMode && (
        <div
          data-map-interactive="true"
          className="pointer-events-none absolute top-3 right-3 z-20 flex items-center gap-1.5 rounded-full border border-stellar/60 bg-stellar/20 px-3 py-1 text-[11px] font-medium text-stellar shadow-sm backdrop-blur-md"
        >
          <Crosshair className="h-3.5 w-3.5" />
          <span>Cliquez sur la carte pour poser un repère</span>
        </div>
      )}

      {/* Fiche détail du pin sélectionné */}
      {selectedPin && (
        <div
          data-map-interactive="true"
          className="absolute bottom-3 left-3 z-30 w-[290px] max-w-[calc(100%-130px)] rounded-[var(--radius-card)] border border-stellar/45 bg-ink-deep/95 p-3 shadow-xl backdrop-blur-md"
        >
          <div className="flex items-start justify-between gap-2">
            <div className="min-w-0">
              <div className="flex items-center gap-1.5">
                <span
                  className={[
                    "inline-flex items-center gap-1 rounded-full border px-1.5 py-0.5 text-[10px] font-medium",
                    getPinCategoryMeta(selectedPin.category).badgeClass,
                  ].join(" ")}
                >
                  <PinCategoryIcon
                    category={selectedPin.category}
                    className="h-2.5 w-2.5"
                  />
                  {getPinCategoryMeta(selectedPin.category).label}
                </span>
                <span className="font-mono text-[10px] text-parchment-muted">
                  {(selectedPin.x * 100).toFixed(0)}%, {(selectedPin.y * 100).toFixed(0)}%
                </span>
              </div>
              <h4 className="mt-1 truncate font-display text-base font-semibold text-parchment">
                {selectedPin.label}
              </h4>
            </div>

            <button
              type="button"
              onClick={() => onSelectPin(null)}
              aria-label="Fermer les détails du repère"
              className="cursor-pointer rounded p-1 text-parchment-muted transition-colors hover:bg-surface-elevated hover:text-parchment"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>

          {selectedPin.notes.trim() && (
            <p className="mt-1.5 text-[11px] leading-relaxed text-parchment-soft">
              {selectedPin.notes}
            </p>
          )}

          {/* Données DB liées (horaires, météo, saison, lieu) */}
          {selectedEntry && (
            <div className="mt-2 rounded-lg border border-bamboo/35 bg-celadon/15 p-2 text-[11px]">
              <div className="flex items-center justify-between gap-2">
                <span className="truncate font-medium text-parchment">
                  {selectedEntry.nameFr || selectedEntry.nameEn}
                </span>
                {selectedEntry.sellPrice !== null && (
                  <span className="inline-flex shrink-0 items-center gap-0.5 font-mono text-[10px] text-stellar">
                    <Coins className="h-3 w-3" />
                    {selectedEntry.sellPrice}
                  </span>
                )}
              </div>

              <div className="mt-1.5 grid grid-cols-2 gap-1.5 text-[10px] text-parchment-soft">
                <div className="flex items-center gap-1">
                  <Clock className="h-3 w-3 shrink-0 text-stellar" />
                  <span className="truncate">
                    {selectedEntry.timeWindow || "Toute heure"}
                  </span>
                </div>
                <div className="flex items-center gap-1">
                  <CloudSun className="h-3 w-3 shrink-0 text-bamboo" />
                  <span className="truncate">
                    {selectedEntry.weather || "Toute météo"}
                  </span>
                </div>
              </div>

              {(selectedEntry.season || selectedEntry.location) && (
                <div className="mt-1 flex items-center gap-1.5 truncate text-[10px] text-parchment-muted">
                  <MapPinIcon className="h-2.5 w-2.5 shrink-0" />
                  <span className="truncate">
                    {[selectedEntry.location, selectedEntry.season]
                      .filter(Boolean)
                      .join(" · ")}
                  </span>
                </div>
              )}
            </div>
          )}

          <div className="mt-2.5 flex items-center justify-end gap-1.5 border-t border-border-subtle pt-2">
            <button
              type="button"
              onClick={() => onEditPin(selectedPin)}
              className="inline-flex cursor-pointer items-center gap-1 rounded-md border border-border-subtle bg-surface-elevated px-2 py-1 text-[11px] text-parchment transition-colors hover:border-stellar/50 hover:text-stellar"
            >
              <Edit3 className="h-3 w-3" />
              Modifier
            </button>
            <button
              type="button"
              onClick={() => onDeletePin(selectedPin)}
              className="inline-flex cursor-pointer items-center gap-1 rounded-md border border-plum/40 bg-plum/12 px-2 py-1 text-[11px] text-plum transition-colors hover:bg-plum/22"
            >
              <Trash2 className="h-3 w-3" />
              Supprimer
            </button>
          </div>
        </div>
      )}

      {/* Contrôles flottants zoom / reset / coordonnées */}
      <div
        data-map-interactive="true"
        className="absolute right-3 bottom-3 z-20 flex items-center gap-1.5"
      >
        {cursorCoords && (
          <span className="hidden rounded-md border border-border-subtle bg-ink-deep/85 px-2 py-1 font-mono text-[10px] text-parchment-muted sm:inline-block">
            {cursorCoords.x.toFixed(2)}, {cursorCoords.y.toFixed(2)}
          </span>
        )}
        <div className="flex items-center rounded-lg border border-border-subtle bg-ink-deep/90 p-0.5 shadow-md backdrop-blur-md">
          <button
            type="button"
            onClick={() => zoomAt(transform.scale / 1.25)}
            aria-label="Dézoomer"
            className="cursor-pointer rounded p-1.5 text-parchment-soft transition-colors hover:bg-surface-elevated hover:text-parchment"
          >
            <Minus className="h-3.5 w-3.5" />
          </button>
          <span className="min-w-[42px] text-center font-mono text-[10px] text-parchment">
            {Math.round(transform.scale * 100)}%
          </span>
          <button
            type="button"
            onClick={() => zoomAt(transform.scale * 1.25)}
            aria-label="Zoomer"
            className="cursor-pointer rounded p-1.5 text-parchment-soft transition-colors hover:bg-surface-elevated hover:text-parchment"
          >
            <Plus className="h-3.5 w-3.5" />
          </button>
          <div className="mx-0.5 h-4 w-px bg-border-subtle" />
          <button
            type="button"
            onClick={handleResetView}
            aria-label="Réinitialiser la vue"
            title="Réinitialiser la vue"
            className="cursor-pointer rounded p-1.5 text-parchment-soft transition-colors hover:bg-surface-elevated hover:text-stellar"
          >
            <RotateCcw className="h-3.5 w-3.5" />
          </button>
        </div>
      </div>

      {/* Légende raccourci clic droit */}
      {!selectedPin && (
        <div className="pointer-events-none absolute bottom-3 left-3 z-10 flex items-center gap-1.5 rounded-md border border-border-subtle/70 bg-ink-deep/75 px-2 py-1 text-[10px] text-parchment-muted">
          <Compass className="h-3 w-3 text-stellar/80" />
          <span>Molette : zoom · Glisser : déplacer · Clic droit : poser un repère</span>
        </div>
      )}
    </div>
  );
}

function ProceduralMapBackdrop({ mapName }: { mapName: string }) {
  return (
    <svg
      viewBox="0 0 1000 620"
      className="pointer-events-none block h-full w-full rounded-lg"
      preserveAspectRatio="xMidYMid slice"
    >
      <defs>
        <radialGradient id="pp-map-glow" cx="50%" cy="48%" r="60%">
          <stop offset="0%" stopColor="var(--theme-ink)" stopOpacity="0.95" />
          <stop offset="65%" stopColor="var(--theme-ink-deep)" stopOpacity="0.98" />
          <stop offset="100%" stopColor="var(--theme-ink-deep)" stopOpacity="1" />
        </radialGradient>
        <pattern
          id="pp-map-grid"
          width="50"
          height="50"
          patternUnits="userSpaceOnUse"
        >
          <path
            d="M 50 0 L 0 0 0 50"
            fill="none"
            stroke="var(--theme-bamboo)"
            strokeOpacity="0.14"
            strokeWidth="1"
          />
        </pattern>
      </defs>
      <rect width="1000" height="620" fill="url(#pp-map-glow)" />
      <rect width="1000" height="620" fill="url(#pp-map-grid)" />

      {/* Courbes topographiques stylisées */}
      <g fill="none" stroke="var(--theme-bamboo)" strokeOpacity="0.22" strokeWidth="1.5">
        <ellipse cx="500" cy="310" rx="340" ry="205" />
        <ellipse cx="500" cy="310" rx="255" ry="150" strokeDasharray="6 6" />
        <ellipse cx="500" cy="310" rx="165" ry="95" stroke="var(--theme-gold)" strokeOpacity="0.24" />
      </g>

      {/* Axes cardinaux */}
      <g stroke="var(--theme-gold)" strokeOpacity="0.18" strokeWidth="1">
        <line x1="500" y1="30" x2="500" y2="590" />
        <line x1="40" y1="310" x2="960" y2="310" />
      </g>

      {/* Repères cardinaux */}
      <g
        fill="var(--theme-gold)"
        fillOpacity="0.52"
        fontSize="14"
        fontFamily="serif"
        textAnchor="middle"
      >
        <text x="500" y="24">N</text>
        <text x="500" y="608">S</text>
        <text x="24" y="315">O</text>
        <text x="976" y="315">E</text>
      </g>

      {/* Titre filigrane */}
      <text
        x="500"
        y="316"
        textAnchor="middle"
        fill="var(--theme-text-primary)"
        fillOpacity="0.22"
        fontSize="26"
        fontFamily="Georgia, serif"
        letterSpacing="4"
      >
        {mapName.toUpperCase()}
      </text>
    </svg>
  );
}
