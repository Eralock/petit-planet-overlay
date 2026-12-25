import {
  Globe,
  ImagePlus,
  Loader2,
  Map as MapIcon,
  Trash2,
  X,
} from "lucide-react";
import { useRef, useState, type ChangeEvent, type FormEvent } from "react";
import { createPortal } from "react-dom";
import type { MapCategory, MapRecord, UpsertMapInput } from "../../db/types";
import { CachedImage } from "../common/CachedImage";

const MAX_IMAGE_BYTES = 2 * 1024 * 1024; // 2 Mo
const MAX_DIMENSION = 2048;

const MAP_CATEGORY_OPTIONS: { id: MapCategory; label: string }[] = [
  { id: "home", label: "Planète Natale" },
  { id: "bazaar", label: "Grand Bazar" },
  { id: "islet", label: "Îlot Starsea" },
  { id: "seasonal", label: "Saisonnière" },
  { id: "custom", label: "Custom" },
];

const EMBED_PRESETS = [
  { label: "petitplanet.eu", url: "https://petitplanet.eu/" },
  {
    label: "petitplanet.ink",
    url: "https://petitplanet.ink/database/islets/",
  },
];

interface CompressedImageResult {
  dataUrl: string;
  width: number;
  height: number;
  byteSize: number;
}

function estimateDataUrlBytes(dataUrl: string): number {
  const commaIdx = dataUrl.indexOf(",");
  if (commaIdx === -1) return dataUrl.length;
  const base64Len = dataUrl.length - commaIdx - 1;
  return Math.floor((base64Len * 3) / 4);
}

async function compressImageFile(file: File): Promise<CompressedImageResult> {
  const objectUrl = URL.createObjectURL(file);
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = () => reject(new Error("Impossible de décoder l'image."));
      el.src = objectUrl;
    });

    const ratio = Math.min(
      1,
      MAX_DIMENSION / Math.max(img.naturalWidth || 1, img.naturalHeight || 1),
    );
    let targetW = Math.max(1, Math.round(img.naturalWidth * ratio));
    let targetH = Math.max(1, Math.round(img.naturalHeight * ratio));

    const canvas = document.createElement("canvas");
    const ctx = canvas.getContext("2d");
    if (!ctx) {
      throw new Error("Contexte canvas 2D indisponible.");
    }

    const mimeCandidates = ["image/webp", "image/jpeg"];
    const qualities = [0.86, 0.72, 0.58, 0.44, 0.32];

    try {
      for (let scalePass = 0; scalePass < 3; scalePass++) {
        canvas.width = targetW;
        canvas.height = targetH;
        ctx.clearRect(0, 0, targetW, targetH);
        ctx.drawImage(img, 0, 0, targetW, targetH);

        for (const mime of mimeCandidates) {
          for (const q of qualities) {
            const dataUrl = canvas.toDataURL(mime, q);
            if (!dataUrl.startsWith(`data:${mime}`)) continue;
            const byteSize = estimateDataUrlBytes(dataUrl);
            if (byteSize < MAX_IMAGE_BYTES) {
              return { dataUrl, width: targetW, height: targetH, byteSize };
            }
          }
        }

        targetW = Math.max(320, Math.round(targetW * 0.75));
        targetH = Math.max(320, Math.round(targetH * 0.75));
      }

      throw new Error("L'image reste supérieure à 2 Mo après compression.");
    } finally {
      // Nettoyage mémoire GPU du canvas temporaire
      canvas.width = 0;
      canvas.height = 0;
    }
  } finally {
    URL.revokeObjectURL(objectUrl);
  }
}

function slugify(value: string): string {
  const base = value
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
  return base || `map-${Date.now()}`;
}

interface AddMapModalProps {
  initialMap?: MapRecord | null;
  onClose: () => void;
  onSave: (input: UpsertMapInput) => Promise<void>;
  onDelete?: (mapId: string) => Promise<void>;
}

export function AddMapModal({
  initialMap,
  onClose,
  onSave,
  onDelete,
}: AddMapModalProps) {
  const isEditing = Boolean(initialMap);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const [name, setName] = useState(initialMap?.name ?? "");
  const [category, setCategory] = useState<MapCategory>(
    (MAP_CATEGORY_OPTIONS.some((o) => o.id === initialMap?.category)
      ? initialMap?.category
      : "custom") as MapCategory,
  );
  const [imageSource, setImageSource] = useState(initialMap?.imageSource ?? "");
  const [width, setWidth] = useState(initialMap?.width || 1024);
  const [height, setHeight] = useState(initialMap?.height || 1024);
  const [imageInfo, setImageInfo] = useState<string | null>(null);
  const [webEmbedUrl, setWebEmbedUrl] = useState(initialMap?.webEmbedUrl ?? "");

  const [compressing, setCompressing] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleFileChange = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;

    setCompressing(true);
    setError(null);
    try {
      const result = await compressImageFile(file);
      setImageSource(result.dataUrl);
      setWidth(result.width);
      setHeight(result.height);
      const kb = Math.round(result.byteSize / 1024);
      setImageInfo(`${result.width}×${result.height} · ${kb} Ko`);
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setCompressing(false);
    }
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    const cleanName = name.trim();
    if (!cleanName) {
      setError("Le nom de la carte est requis.");
      return;
    }

    const trimmedUrl = webEmbedUrl.trim();
    if (trimmedUrl && !/^https?:\/\//i.test(trimmedUrl)) {
      setError("L'URL Web-Embed doit commencer par http:// ou https://.");
      return;
    }

    setSubmitting(true);
    setError(null);
    try {
      const slug = initialMap?.slug ?? slugify(cleanName);
      const id =
        initialMap?.id ??
        `map-${slug}-${Math.random().toString(36).slice(2, 6)}`;
      await onSave({
        id,
        slug,
        name: cleanName,
        category,
        imageSource: imageSource.trim(),
        webEmbedUrl: trimmedUrl,
        width: width > 0 ? width : 1024,
        height: height > 0 ? height : 1024,
      });
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setSubmitting(false);
    }
  };

  const handleDelete = async () => {
    if (!initialMap || !onDelete) return;
    if (!confirmDelete) {
      setConfirmDelete(true);
      return;
    }
    setSubmitting(true);
    setError(null);
    try {
      await onDelete(initialMap.id);
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
      setSubmitting(false);
    }
  };

  const modal = (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={isEditing ? "Configurer la carte" : "Ajouter une carte"}
      className="pointer-events-auto absolute inset-0 z-20 flex items-center justify-center bg-ink-deep/75 p-4 backdrop-blur-xs"
      onClick={onClose}
    >
      <form
        onSubmit={handleSubmit}
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-[460px] rounded-[var(--radius-card)] border border-stellar/45 bg-ink p-4 shadow-2xl"
      >
        <div className="flex items-center justify-between border-b border-border-subtle pb-2.5">
          <div className="flex items-center gap-2">
            <MapIcon className="h-4 w-4 text-stellar" />
            <h3 className="font-display text-lg font-semibold text-parchment">
              {isEditing ? "Configurer la carte" : "Nouvelle carte"}
            </h3>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Fermer"
            className="cursor-pointer rounded p-1 text-parchment-muted hover:bg-surface-elevated hover:text-parchment"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="mt-3 space-y-3">
          {/* Nom + catégorie */}
          <div className="grid grid-cols-5 gap-2">
            <div className="col-span-3">
              <label className="block text-[11px] font-medium text-parchment-soft">
                Nom
              </label>
              <input
                type="text"
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="Ex. Îlot d'Hiver, Planète Natale..."
                autoFocus
                className="mt-1 w-full rounded-lg border border-border-subtle bg-ink-deep/85 px-2.5 py-1.5 text-xs text-parchment placeholder:text-parchment-muted/70 focus:border-stellar/60 focus:outline-none"
              />
            </div>

            <div className="col-span-2">
              <label className="block text-[11px] font-medium text-parchment-soft">
                Catégorie
              </label>
              <select
                value={category}
                onChange={(e) => setCategory(e.target.value as MapCategory)}
                className="mt-1 w-full rounded-lg border border-border-subtle bg-ink-deep/90 px-2 py-1.5 text-xs text-parchment focus:border-stellar/60 focus:outline-none"
              >
                {MAP_CATEGORY_OPTIONS.map((opt) => (
                  <option key={opt.id} value={opt.id}>
                    {opt.label}
                  </option>
                ))}
              </select>
            </div>
          </div>

          {/* Image locale (Canvas natif) */}
          <div className="rounded-lg border border-border-subtle bg-ink-deep/55 p-2.5">
            <div className="flex items-center justify-between gap-2">
              <span className="flex items-center gap-1.5 text-[11px] font-medium text-parchment-soft">
                <ImagePlus className="h-3.5 w-3.5 text-bamboo" />
                Image Canvas natif (compressée &lt; 2 Mo)
              </span>
              <input
                ref={fileInputRef}
                type="file"
                accept="image/png,image/jpeg,image/webp,image/avif"
                onChange={handleFileChange}
                className="hidden"
              />
              <div className="flex items-center gap-1.5">
                {imageSource && (
                  <button
                    type="button"
                    onClick={() => {
                      setImageSource("");
                      setImageInfo(null);
                    }}
                    className="cursor-pointer rounded px-1.5 py-0.5 text-[10px] text-parchment-muted hover:text-plum"
                  >
                    Retirer
                  </button>
                )}
                <button
                  type="button"
                  disabled={compressing}
                  onClick={() => fileInputRef.current?.click()}
                  className="inline-flex cursor-pointer items-center gap-1 rounded-md border border-bamboo/50 bg-bamboo/15 px-2 py-1 text-[11px] font-medium text-bamboo transition-colors hover:bg-bamboo/25 disabled:opacity-50"
                >
                  {compressing ? (
                    <Loader2 className="h-3 w-3 animate-spin" />
                  ) : (
                    <ImagePlus className="h-3 w-3" />
                  )}
                  Choisir un fichier
                </button>
              </div>
            </div>

            {imageSource && (
              <div className="mt-2 flex items-center gap-2.5">
                <CachedImage
                  src={imageSource}
                  alt="Aperçu carte"
                  loading="eager"
                  className="h-12 w-16 shrink-0 rounded border border-border-subtle bg-ink-deep/80 object-contain p-0.5"
                  fallback={
                    <div className="flex h-12 w-16 shrink-0 items-center justify-center rounded border border-border-subtle bg-ink-deep text-parchment-muted">
                      <MapIcon className="h-4 w-4" />
                    </div>
                  }
                />
                <div className="min-w-0 flex-1 text-[10px] text-parchment-muted">
                  <div className="truncate text-parchment-soft">
                    {imageSource.startsWith("data:")
                      ? "Image locale optimisée"
                      : imageSource}
                  </div>
                  <div className="font-mono">
                    {imageInfo ?? `${width}×${height}`}
                  </div>
                </div>
              </div>
            )}
          </div>

          {/* URL Web-Embed */}
          <div>
            <div className="flex items-center justify-between">
              <label className="flex items-center gap-1.5 text-[11px] font-medium text-parchment-soft">
                <Globe className="h-3.5 w-3.5 text-stellar" />
                Lien site interactif externe (optionnel)
              </label>
              <div className="flex items-center gap-1">
                {EMBED_PRESETS.map((preset) => (
                  <button
                    key={preset.label}
                    type="button"
                    onClick={() => setWebEmbedUrl(preset.url)}
                    className="cursor-pointer rounded border border-border-subtle bg-surface-card px-1.5 py-0.5 font-mono text-[9px] text-parchment-soft transition-colors hover:border-stellar/45 hover:text-stellar"
                  >
                    {preset.label}
                  </button>
                ))}
              </div>
            </div>
            <input
              type="url"
              value={webEmbedUrl}
              onChange={(e) => setWebEmbedUrl(e.target.value)}
              placeholder="https://petitplanet.eu/ ou URL custom"
              className="mt-1 w-full rounded-lg border border-border-subtle bg-ink-deep/85 px-2.5 py-1.5 font-mono text-xs text-parchment placeholder:text-parchment-muted/70 focus:border-stellar/60 focus:outline-none"
            />
          </div>

          {error && (
            <p className="rounded-md border border-plum/45 bg-plum/15 px-2.5 py-1.5 text-[11px] text-plum">
              {error}
            </p>
          )}
        </div>

        <div className="mt-4 flex items-center justify-between border-t border-border-subtle pt-3">
          {isEditing && onDelete ? (
            <button
              type="button"
              disabled={submitting}
              onClick={handleDelete}
              className="inline-flex cursor-pointer items-center gap-1 rounded-lg border border-plum/45 bg-plum/15 px-2.5 py-1.5 text-xs font-medium text-plum transition-colors hover:bg-plum/25 disabled:opacity-50"
            >
              <Trash2 className="h-3.5 w-3.5" />
              {confirmDelete ? "Confirmer suppression ?" : "Supprimer"}
            </button>
          ) : (
            <span />
          )}

          <div className="flex items-center gap-2">
            <button
              type="button"
              disabled={submitting}
              onClick={onClose}
              className="cursor-pointer rounded-lg border border-border-subtle px-3 py-1.5 text-xs text-parchment-soft transition-colors hover:text-parchment"
            >
              Annuler
            </button>
            <button
              type="submit"
              disabled={submitting || compressing}
              className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-stellar/60 bg-stellar/20 px-3.5 py-1.5 text-xs font-medium text-stellar transition-colors hover:bg-stellar/30 disabled:opacity-50"
            >
              {submitting && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
              {isEditing ? "Enregistrer" : "Ajouter"}
            </button>
          </div>
        </div>
      </form>
    </div>
  );

  const modalRoot =
    typeof document !== "undefined"
      ? document.getElementById("overlay-modal-root")
      : null;

  return modalRoot ? createPortal(modal, modalRoot) : modal;
}
