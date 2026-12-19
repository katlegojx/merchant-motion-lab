import { useEffect, useState } from "react";

/** Whether the person has motion turned on in Settings. */
export function isMotionOn(): boolean {
  if (typeof document === "undefined") return false;
  return document.documentElement.dataset.motion === "on";
}

/** Whether the OS/browser asks for reduced motion. */
export function prefersReducedMotion(): boolean {
  if (typeof window === "undefined" || typeof window.matchMedia !== "function") {
    return false;
  }
  return window.matchMedia("(prefers-reduced-motion: reduce)").matches;
}

/** React hook: returns { motionOn, reduced } and updates on changes. */
export function useMotion(): { motionOn: boolean; reduced: boolean } {
  const [motionOn, setMotionOn] = useState<boolean>(isMotionOn());
  const [reduced, setReduced] = useState<boolean>(prefersReducedMotion());

  useEffect(() => {
    const root = document.documentElement;
    const observer = new MutationObserver(() => setMotionOn(isMotionOn()));
    observer.observe(root, { attributes: true, attributeFilter: ["data-motion"] });

    let mq: MediaQueryList | null = null;
    const handler = () => setReduced(prefersReducedMotion());
    if (typeof window.matchMedia === "function") {
      mq = window.matchMedia("(prefers-reduced-motion: reduce)");
      mq.addEventListener("change", handler);
    }

    return () => {
      observer.disconnect();
      if (mq) mq.removeEventListener("change", handler);
    };
  }, []);

  return { motionOn, reduced };
}

/** True when ambient/FX should actually run (motion on AND not reduced). */
export function useMotionActive(): boolean {
  const { motionOn, reduced } = useMotion();
  return motionOn && !reduced;
}
