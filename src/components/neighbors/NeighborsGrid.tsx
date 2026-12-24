import { useMemo, useState } from "react";
import { Cake, Gift, RotateCcw, Search, Sparkles, UserRound } from "lucide-react";
import type { Entry } from "../../db/types";
import { CachedImage } from "../common/CachedImage";
import {
  isBirthdayToday,
  parseNeighborMetadata,
  type NeighborMetadata,
} from "./neighborUtils";

interface NeighborsGridProps {
  entries: Entry[];
  searchQuery: string;
  loading: boolean;
  onSelectEntry: (entry: Entry) => void;
}

interface EnrichedNeighbor {
  entry: Entry;
  meta: NeighborMetadata;
  birthday: ReturnType<typeof isBirthdayToday>;
}

function NeighborAvatar({
  thumbUrl,
  name,
}: {
  thumbUrl?: string;
  name: string;
}) {
  const fallback = (
    <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-full border border-plum/35 bg-plum/15 text-plum">
      <UserRound className="h-5 w-5" aria-hidden="true" />
    </div>
  );

  return (
    <CachedImage
      src={thumbUrl}
      alt={name}
      loading="lazy"
      className="h-12 w-12 shrink-0 rounded-full border border-plum/35 bg-ink-deep/80 object-contain object-top p-0.5"
      fallback={fallback}
    />
  );
}

export function NeighborsGrid({
  entries,
  searchQuery,
  loading,
  onSelectEntry,
}: NeighborsGridProps) {
  const [speciesFilter, setSpeciesFilter] = useState("");
  const [giftQuery, setGiftQuery] = useState("");
  const [onlyBirthdayToday, setOnlyBirthdayToday] = useState(false);

  const now = useMemo(() => new Date(), []);

  const enriched = useMemo<EnrichedNeighbor[]>(() => {
    return entries.map((entry) => {
      const meta = parseNeighborMetadata(entry);
      const birthday = isBirthdayToday(meta.birthday, now);
      return { entry, meta, birthday };
    });
  }, [entries, now]);

  const speciesOptions = useMemo(() => {
    const set = new Set<string>();
    for (const item of enriched) {
      if (item.meta.species) {
        set.add(item.meta.species);
      }
    }
    return Array.from(set).sort((a, b) =>
      a.localeCompare(b, "fr", { sensitivity: "base" }),
    );
  }, [enriched]);

  const filtered = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const gq = giftQuery.trim().toLowerCase();

    return enriched
      .filter(({ entry, meta, birthday }) => {
        if (onlyBirthdayToday && !birthday.isToday) {
          return false;
        }
        if (
          speciesFilter &&
          (meta.species ?? "").toLowerCase() !== speciesFilter.toLowerCase()
        ) {
          return false;
        }
        if (q) {
          const matchName =
            entry.nameFr.toLowerCase().includes(q) ||
            entry.nameEn.toLowerCase().includes(q) ||
            (meta.species ?? "").toLowerCase().includes(q) ||
            (meta.role ?? "").toLowerCase().includes(q);
          if (!matchName) return false;
        }
        if (gq) {
          const gifts = meta.favoriteGifts ?? [];
          const matchGift =
            gifts.some((g) => g.toLowerCase().includes(gq)) ||
            (meta.signatureSet ?? "").toLowerCase().includes(gq);
          if (!matchGift) return false;
        }
        return true;
      })
      .sort((a, b) => {
        if (a.birthday.isToday !== b.birthday.isToday) {
          return a.birthday.isToday ? -1 : 1;
        }
        return a.entry.nameFr.localeCompare(b.entry.nameFr, "fr", {
          sensitivity: "base",
        });
      });
  }, [enriched, searchQuery, giftQuery, speciesFilter, onlyBirthdayToday]);

  const hasFilters =
    speciesFilter !== "" || giftQuery.trim() !== "" || onlyBirthdayToday;

  return (
    <section className="flex flex-col gap-3">
      {/* Barre de filtres + recherche inversée cadeaux */}
      <div className="flex flex-wrap items-center gap-2 rounded-[var(--radius-card)] border border-border-subtle bg-surface-card p-2.5">
        <div className="relative min-w-[200px] flex-1">
          <Gift
            className="pointer-events-none absolute top-1/2 left-2.5 h-3.5 w-3.5 -translate-y-1/2 text-plum/85"
            aria-hidden="true"
          />
          <input
            type="search"
            value={giftQuery}
            onChange={(e) => setGiftQuery(e.target.value)}
            placeholder="Qui aime cet item ? (cadeau favori...)"
            aria-label="Recherche inversée par cadeau favori"
            className="w-full rounded-lg border border-border-subtle bg-ink-deep/65 py-1.5 pr-3 pl-8 text-xs text-parchment placeholder:text-parchment-muted focus:border-plum/60 focus:outline-none"
          />
        </div>

        <select
          value={speciesFilter}
          onChange={(e) => setSpeciesFilter(e.target.value)}
          aria-label="Filtrer par espèce"
          className="cursor-pointer rounded-lg border border-border-subtle bg-ink-deep/65 px-2.5 py-1.5 text-xs text-parchment focus:border-plum/60 focus:outline-none"
        >
          <option value="">Toutes espèces</option>
          {speciesOptions.map((sp) => (
            <option key={sp} value={sp}>
              {sp}
            </option>
          ))}
        </select>

        <button
          type="button"
          onClick={() => setOnlyBirthdayToday((prev) => !prev)}
          className={[
            "inline-flex cursor-pointer items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-xs font-medium transition-colors",
            onlyBirthdayToday
              ? "border-plum/65 bg-plum/20 text-plum"
              : "border-border-subtle bg-ink-deep/65 text-parchment-soft hover:border-plum/40 hover:text-parchment",
          ].join(" ")}
        >
          <Cake className="h-3.5 w-3.5" />
          <span>Anniversaires du jour</span>
        </button>

        {hasFilters && (
          <button
            type="button"
            onClick={() => {
              setSpeciesFilter("");
              setGiftQuery("");
              setOnlyBirthdayToday(false);
            }}
            className="inline-flex cursor-pointer items-center gap-1 rounded-lg border border-border-subtle bg-ink-deep/55 px-2 py-1.5 text-[11px] text-parchment-muted hover:text-parchment"
          >
            <RotateCcw className="h-3 w-3" />
            <span>Réinitialiser</span>
          </button>
        )}
      </div>

      {loading ? (
        <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-3">
          {Array.from({ length: 6 }).map((_, idx) => (
            <div
              key={idx}
              className="h-32 animate-pulse rounded-[var(--radius-card)] border border-border-subtle bg-surface-card"
            />
          ))}
        </div>
      ) : filtered.length === 0 ? (
        <div className="flex flex-col items-center justify-center gap-2 rounded-[var(--radius-card)] border border-border-subtle bg-surface-card px-4 py-10 text-center">
          <Search className="h-5 w-5 text-parchment-muted" />
          <p className="text-xs text-parchment-soft">
            Aucun voisin ne correspond aux critères actuels.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-3">
          {filtered.map(({ entry, meta, birthday }) => (
            <article
              key={entry.id}
              onClick={() => onSelectEntry(entry)}
              role="button"
              tabIndex={0}
              onKeyDown={(e) => {
                if (e.key === "Enter" || e.key === " ") {
                  e.preventDefault();
                  onSelectEntry(entry);
                }
              }}
              className={[
                "group flex cursor-pointer flex-col justify-between gap-2.5 rounded-[var(--radius-card)] border bg-surface-card p-3.5 text-left transition-all duration-150 hover:border-plum/55 hover:bg-surface-elevated focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-plum/70",
                birthday.isToday
                  ? "border-plum/70 shadow-[0_0_0_1px_rgba(226,143,136,0.22)]"
                  : "border-border-subtle",
              ].join(" ")}
            >
              <div className="flex items-start justify-between gap-2">
                <div className="flex min-w-0 items-center gap-2.5">
                  <NeighborAvatar thumbUrl={meta.thumbUrl} name={entry.nameFr} />

                  <div className="min-w-0">
                    <h3 className="truncate font-display text-base font-semibold text-parchment group-hover:text-plum">
                      {entry.nameFr}
                    </h3>
                    {entry.nameEn &&
                      entry.nameEn.toLowerCase() !==
                        entry.nameFr.toLowerCase() && (
                        <p className="truncate text-[11px] text-parchment-muted">
                          {entry.nameEn}
                        </p>
                      )}
                  </div>
                </div>

                {birthday.isToday ? (
                  <span className="inline-flex shrink-0 items-center gap-1 rounded-full border border-plum/65 bg-plum/20 px-2 py-0.5 text-[10px] font-semibold text-plum">
                    <Cake className="h-3 w-3" />
                    Aujourd'hui
                  </span>
                ) : birthday.formatted ? (
                  <span className="inline-flex shrink-0 items-center gap-1 rounded-full border border-border-subtle bg-ink-deep/60 px-2 py-0.5 text-[10px] text-parchment-soft">
                    <Cake className="h-2.5 w-2.5 text-plum/80" />
                    {birthday.formatted}
                  </span>
                ) : null}
              </div>

              {/* Espèce / Rôle / Galaxie */}
              <div className="flex flex-wrap items-center gap-1.5 text-[11px]">
                {meta.species && (
                  <span className="rounded-md border border-bamboo/30 bg-celadon/25 px-1.5 py-0.5 text-bamboo">
                    {meta.species}
                  </span>
                )}
                {meta.role && (
                  <span className="rounded-md border border-border-subtle bg-ink-deep/50 px-1.5 py-0.5 text-parchment-soft">
                    {meta.role}
                  </span>
                )}
                {(meta.galaxy || entry.region) && (
                  <span className="inline-flex items-center gap-1 text-parchment-muted">
                    <Sparkles className="h-2.5 w-2.5 text-stellar/80" />
                    {meta.galaxy ?? entry.region}
                  </span>
                )}
              </div>

              {/* Cadeaux favoris */}
              {meta.favoriteGifts && meta.favoriteGifts.length > 0 && (
                <div className="flex flex-wrap items-center gap-1 border-t border-border-subtle/70 pt-2">
                  <Gift className="mr-0.5 h-3 w-3 shrink-0 text-plum/80" />
                  {meta.favoriteGifts.slice(0, 4).map((gift) => (
                    <button
                      key={gift}
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        setGiftQuery(gift);
                      }}
                      title={`Filtrer les voisins qui aiment « ${gift} »`}
                      className="cursor-pointer rounded border border-plum/30 bg-plum/10 px-1.5 py-0.5 text-[10px] text-parchment-soft transition-colors hover:border-plum/60 hover:bg-plum/25 hover:text-parchment"
                    >
                      {gift}
                    </button>
                  ))}
                  {meta.favoriteGifts.length > 4 && (
                    <span className="text-[10px] text-parchment-muted">
                      +{meta.favoriteGifts.length - 4}
                    </span>
                  )}
                </div>
              )}
            </article>
          ))}
        </div>
      )}
    </section>
  );
}
