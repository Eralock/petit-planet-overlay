import {
  useEffect,
  useRef,
  useState,
  type ReactNode,
  type RefObject,
} from "react";
import { getCachedImageSync, resolveCachedImage } from "../../services/images";

interface CachedImageProps {
  src?: string | null;
  alt: string;
  className?: string;
  fallback: ReactNode;
  loading?: "lazy" | "eager";
  decoding?: "async" | "sync" | "auto";
  draggable?: boolean;
  imgRef?: RefObject<HTMLImageElement | null>;
  onError?: () => void;
  onLoad?: () => void;
}

export function CachedImage({
  src,
  alt,
  className,
  fallback,
  loading = "lazy",
  decoding = "async",
  draggable,
  imgRef,
  onError,
  onLoad,
}: CachedImageProps) {
  const trimmed = src?.trim() ?? "";
  const syncCached = trimmed ? getCachedImageSync(trimmed) : null;

  const [resolvedSrc, setResolvedSrc] = useState<string | null>(syncCached);
  const [failed, setFailed] = useState(false);
  const [inView, setInView] = useState(loading === "eager" || syncCached !== null);

  const sentinelRef = useRef<HTMLSpanElement | null>(null);
  const onErrorRef = useRef(onError);
  onErrorRef.current = onError;

  useEffect(() => {
    setFailed(false);
    const immediate = trimmed ? getCachedImageSync(trimmed) : null;
    setResolvedSrc(immediate);
    setInView(loading === "eager" || immediate !== null);
  }, [trimmed, loading]);

  useEffect(() => {
    if (!trimmed || inView) return;
    const el = sentinelRef.current;
    if (!el || typeof IntersectionObserver === "undefined") {
      setInView(true);
      return;
    }

    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((entry) => entry.isIntersecting)) {
          setInView(true);
          observer.disconnect();
        }
      },
      { rootMargin: "120px" },
    );

    observer.observe(el);
    return () => observer.disconnect();
  }, [trimmed, inView]);

  useEffect(() => {
    if (!trimmed || !inView || resolvedSrc || failed) return;

    let cancelled = false;
    resolveCachedImage(trimmed)
      .then((dataUrl) => {
        if (cancelled) return;
        if (dataUrl) {
          setResolvedSrc(dataUrl);
        } else {
          setFailed(true);
          onErrorRef.current?.();
        }
      })
      .catch(() => {
        if (!cancelled) {
          setFailed(true);
          onErrorRef.current?.();
        }
      });

    return () => {
      cancelled = true;
    };
  }, [trimmed, inView, resolvedSrc, failed]);

  if (!trimmed || failed) {
    return <>{fallback}</>;
  }

  if (!resolvedSrc) {
    return (
      <span
        ref={sentinelRef}
        aria-hidden="true"
        className="inline-flex h-full w-full items-center justify-center animate-pulse opacity-65"
      >
        {fallback}
      </span>
    );
  }

  return (
    <img
      ref={imgRef}
      src={resolvedSrc}
      alt={alt}
      loading={loading}
      decoding={decoding}
      draggable={draggable}
      onLoad={onLoad}
      onError={() => {
        setFailed(true);
        onErrorRef.current?.();
      }}
      className={className}
    />
  );
}
