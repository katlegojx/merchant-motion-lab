import { useEffect, useRef } from "react";
import { useMotionActive } from "./useMotion";

/**
 * Ambient animated background. Renders a fixed full-screen canvas behind
 * everything. Only runs when motion is active (motion on + not reduced).
 */
export function AmbientBg() {
  const active = useMotionActive();
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    if (!active) return;
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    let raf = 0;
    let w = 0;
    let h = 0;

    function resize() {
      w = window.innerWidth;
      h = window.innerHeight;
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      canvas!.width = Math.floor(w * dpr);
      canvas!.height = Math.floor(h * dpr);
      canvas!.style.width = w + "px";
      canvas!.style.height = h + "px";
      ctx!.setTransform(dpr, 0, 0, dpr, 0, 0);
    }
    resize();
    window.addEventListener("resize", resize);

    let t = 0;
    function frame() {
      t += 0.003;
      ctx!.clearRect(0, 0, w, h);
      const g1 = ctx!.createRadialGradient(
        w * (0.3 + 0.15 * Math.sin(t)),
        h * (0.25 + 0.1 * Math.cos(t * 1.3)),
        0,
        w * (0.3 + 0.15 * Math.sin(t)),
        h * (0.25 + 0.1 * Math.cos(t * 1.3)),
        Math.max(w, h) * 0.55,
      );
      const accent = getComputedStyle(document.documentElement)
        .getPropertyValue("--accent")
        .trim();
      g1.addColorStop(0, (accent || "#ffcc00") + "22");
      g1.addColorStop(1, "transparent");
      ctx!.fillStyle = g1;
      ctx!.fillRect(0, 0, w, h);

      const g2 = ctx!.createRadialGradient(
        w * (0.75 + 0.1 * Math.cos(t * 0.9)),
        h * (0.7 + 0.08 * Math.sin(t * 1.1)),
        0,
        w * (0.75 + 0.1 * Math.cos(t * 0.9)),
        h * (0.7 + 0.08 * Math.sin(t * 1.1)),
        Math.max(w, h) * 0.5,
      );
      g2.addColorStop(0, "rgba(255,255,255,0.06)");
      g2.addColorStop(1, "transparent");
      ctx!.fillStyle = g2;
      ctx!.fillRect(0, 0, w, h);

      raf = requestAnimationFrame(frame);
    }
    raf = requestAnimationFrame(frame);

    return () => {
      cancelAnimationFrame(raf);
      window.removeEventListener("resize", resize);
    };
  }, [active]);

  if (!active) return null;

  return (
    <canvas
      ref={canvasRef}
      aria-hidden="true"
      style={{
        position: "fixed",
        inset: 0,
        zIndex: 0,
        pointerEvents: "none",
        opacity: 0.9,
      }}
    />
  );
}
