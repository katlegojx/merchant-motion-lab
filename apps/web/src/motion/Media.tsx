import React, { useEffect, useRef, useState } from "react";

type MediaProps = {
  src: string;
  poster?: string;
  alt?: string;
  kind?: "image" | "video";
  className?: string;
};

/**
 * Lazy media. Images load on intersection; videos autoplay (muted) when in
 * view and pause when out. Reduced-motion disables autoplay.
 */
export function Media({ src, poster, alt, kind = "image", className }: MediaProps) {
  const ref = useRef<HTMLElement | null>(null);
  const [visible, setVisible] = useState(false);

  useEffect(() => {
    const node = ref.current;
    if (!node) return;
    if (typeof IntersectionObserver === "undefined") {
      setVisible(true);
      return;
    }
    const io = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (entry.isIntersecting) setVisible(true);
        }
      },
      { rootMargin: "120px" },
    );
    io.observe(node);
    return () => io.disconnect();
  }, []);

  if (kind === "video") {
    return (
      <video
        ref={ref as React.RefObject<HTMLVideoElement>}
        className={className}
        poster={poster}
        src={visible ? src : undefined}
        muted
        loop
        playsInline
        autoPlay={visible && !prefersReducedMotionLocal()}
        aria-label={alt}
      />
    );
  }

  return (
    <img
      ref={ref as React.RefObject<HTMLImageElement>}
      className={className}
      src={visible ? src : poster || undefined}
      alt={alt ?? ""}
      loading="lazy"
    />
  );
}

function prefersReducedMotionLocal(): boolean {
  if (typeof window === "undefined" || typeof window.matchMedia !== "function")
    return false;
  return window.matchMedia("(prefers-reduced-motion: reduce)").matches;
}
