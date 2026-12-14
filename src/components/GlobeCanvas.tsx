"use client";

import { useEffect, useRef } from "react";

interface NodePoint {
  lat: number;
  lon: number;
  accent: "magenta" | "teal" | "muted";
  label?: string;
}

const NODES: NodePoint[] = [
  { lat: 37.77, lon: -122.41, accent: "magenta", label: "JitoSOL" },
  { lat: 40.71, lon: -74.0, accent: "teal", label: "mSOL" },
  { lat: 51.5, lon: -0.12, accent: "magenta", label: "bSOL" },
  { lat: 47.37, lon: 8.54, accent: "teal" },
  { lat: 1.35, lon: 103.82, accent: "magenta", label: "Jupiter v2" },
  { lat: 35.68, lon: 139.65, accent: "teal" },
  { lat: -33.86, lon: 151.2, accent: "muted" },
  { lat: 52.52, lon: 13.4, accent: "muted" },
  { lat: 25.2, lon: 55.27, accent: "teal" },
  { lat: -23.55, lon: -46.63, accent: "muted" },
  { lat: 43.65, lon: -79.38, accent: "muted" },
  { lat: 37.56, lon: 126.97, accent: "magenta" },
];

const ARCS: Array<[number, number, "magenta" | "teal"]> = [
  [0, 1, "teal"],
  [1, 2, "magenta"],
  [2, 4, "teal"],
  [4, 5, "magenta"],
  [0, 4, "magenta"],
  [2, 8, "teal"],
  [3, 11, "teal"],
];

function toXYZ(lat: number, lon: number, r: number) {
  const phi = ((90 - lat) * Math.PI) / 180;
  const theta = ((lon + 180) * Math.PI) / 180;
  return {
    x: -r * Math.sin(phi) * Math.cos(theta),
    y: r * Math.cos(phi),
    z: r * Math.sin(phi) * Math.sin(theta),
  };
}

export function GlobeCanvas() {
  const canvasRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    const prefersReduced = window.matchMedia(
      "(prefers-reduced-motion: reduce)"
    ).matches;

    let rotY = 0.45;
    let rotX = 0.28;
    let velY = 0.0028;
    let dragging = false;
    let lastX = 0;
    let lastY = 0;
    let rafId = 0;

    const resize = () => {
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      const rect = canvas.getBoundingClientRect();
      canvas.width = Math.max(1, Math.floor(rect.width * dpr));
      canvas.height = Math.max(1, Math.floor(rect.height * dpr));
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };

    resize();
    window.addEventListener("resize", resize);

    const project = (x: number, y: number, z: number, cx: number, cy: number) => {
      // Rotate around Y
      const cosY = Math.cos(rotY);
      const sinY = Math.sin(rotY);
      const x1 = x * cosY - z * sinY;
      const z1 = z * cosY + x * sinY;
      // Rotate around X
      const cosX = Math.cos(rotX);
      const sinX = Math.sin(rotX);
      const y2 = y * cosX - z1 * sinX;
      const z2 = z1 * cosX + y * sinX;
      return { x: cx + x1, y: cy + y2, z: z2 };
    };

    const draw = () => {
      const w = canvas.clientWidth;
      const h = canvas.clientHeight;
      const cx = w * 0.54;
      const cy = h * 0.54;
      const r = Math.min(w, h) * 0.43;

      ctx.clearRect(0, 0, w, h);

      // Ambient plum/magenta glow behind globe
      const glow = ctx.createRadialGradient(cx, cy, r * 0.15, cx, cy, r * 1.25);
      glow.addColorStop(0, "rgba(88, 26, 109, 0.34)");
      glow.addColorStop(0.55, "rgba(199, 23, 95, 0.12)");
      glow.addColorStop(1, "rgba(9, 11, 17, 0)");
      ctx.fillStyle = glow;
      ctx.beginPath();
      ctx.arc(cx, cy, r * 1.25, 0, Math.PI * 2);
      ctx.fill();

      // Sphere base
      const sphereGrad = ctx.createRadialGradient(
        cx - r * 0.3,
        cy - r * 0.3,
        r * 0.1,
        cx,
        cy,
        r
      );
      sphereGrad.addColorStop(0, "#191c2b");
      sphereGrad.addColorStop(1, "#090b11");
      ctx.fillStyle = sphereGrad;
      ctx.beginPath();
      ctx.arc(cx, cy, r, 0, Math.PI * 2);
      ctx.fill();

      // Outer hairline
      ctx.strokeStyle = "rgba(255, 255, 255, 0.14)";
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.arc(cx, cy, r, 0, Math.PI * 2);
      ctx.stroke();

      // Latitude & longitude graticules
      ctx.lineWidth = 0.75;
      for (let lat = -60; lat <= 60; lat += 30) {
        ctx.beginPath();
        let started = false;
        for (let lon = -180; lon <= 180; lon += 6) {
          const p3 = toXYZ(lat, lon, r);
          const p2 = project(p3.x, p3.y, p3.z, cx, cy);
          if (p2.z > 0) {
            if (!started) {
              ctx.moveTo(p2.x, p2.y);
              started = true;
            } else {
              ctx.lineTo(p2.x, p2.y);
            }
          } else {
            started = false;
          }
        }
        ctx.strokeStyle = "rgba(140, 155, 181, 0.14)";
        ctx.stroke();
      }

      for (let lon = 0; lon < 180; lon += 30) {
        ctx.beginPath();
        let started = false;
        for (let lat = -90; lat <= 90; lat += 6) {
          const p3 = toXYZ(lat, lon, r);
          const p2 = project(p3.x, p3.y, p3.z, cx, cy);
          if (p2.z > 0) {
            if (!started) {
              ctx.moveTo(p2.x, p2.y);
              started = true;
            } else {
              ctx.lineTo(p2.x, p2.y);
            }
          } else {
            started = false;
          }
        }
        ctx.strokeStyle = "rgba(140, 155, 181, 0.14)";
        ctx.stroke();
      }

      // Liquidity & settlement arcs
      for (const [aIdx, bIdx, color] of ARCS) {
        const a = toXYZ(NODES[aIdx].lat, NODES[aIdx].lon, r);
        const b = toXYZ(NODES[bIdx].lat, NODES[bIdx].lon, r);
        ctx.beginPath();
        let started = false;
        for (let t = 0; t <= 1.001; t += 0.05) {
          const ix = a.x + (b.x - a.x) * t;
          const iy = a.y + (b.y - a.y) * t;
          const iz = a.z + (b.z - a.z) * t;
          const len = Math.hypot(ix, iy, iz) || 1;
          const lift = r * (1 + Math.sin(t * Math.PI) * 0.16);
          const p2 = project(
            (ix / len) * lift,
            (iy / len) * lift,
            (iz / len) * lift,
            cx,
            cy
          );
          if (p2.z > -r * 0.1) {
            if (!started) {
              ctx.moveTo(p2.x, p2.y);
              started = true;
            } else {
              ctx.lineTo(p2.x, p2.y);
            }
          } else {
            started = false;
          }
        }
        ctx.strokeStyle =
          color === "teal"
            ? "rgba(51, 233, 218, 0.72)"
            : "rgba(199, 23, 95, 0.78)";
        ctx.lineWidth = 1.5;
        ctx.stroke();
      }

      // Nodes
      for (const node of NODES) {
        const p3 = toXYZ(node.lat, node.lon, r);
        const p2 = project(p3.x, p3.y, p3.z, cx, cy);
        if (p2.z <= 0) continue;
        const fill =
          node.accent === "teal"
            ? "#33e9da"
            : node.accent === "magenta"
            ? "#c7175f"
            : "#8c9bb5";
        ctx.fillStyle = fill;
        ctx.beginPath();
        ctx.arc(p2.x, p2.y, node.label ? 3.5 : 2.2, 0, Math.PI * 2);
        ctx.fill();

        if (node.label) {
          ctx.font = '500 11px "JetBrains Mono", monospace';
          ctx.fillStyle = "rgba(255, 255, 255, 0.84)";
          ctx.fillText(node.label, p2.x + 7, p2.y + 3);
        }
      }

      if (!dragging && !prefersReduced) {
        rotY += velY;
        velY = velY * 0.96 + 0.0028 * 0.04;
      }

      rafId = requestAnimationFrame(draw);
    };

    const onPointerDown = (e: PointerEvent) => {
      dragging = true;
      lastX = e.clientX;
      lastY = e.clientY;
      canvas.setPointerCapture(e.pointerId);
    };

    const onPointerMove = (e: PointerEvent) => {
      if (!dragging) return;
      const dx = e.clientX - lastX;
      const dy = e.clientY - lastY;
      rotY += dx * 0.006;
      rotX = Math.max(-0.85, Math.min(0.85, rotX + dy * 0.006));
      velY = dx * 0.0025;
      lastX = e.clientX;
      lastY = e.clientY;
    };

    const onPointerUp = (e: PointerEvent) => {
      dragging = false;
      if (canvas.hasPointerCapture(e.pointerId)) {
        canvas.releasePointerCapture(e.pointerId);
      }
    };

    canvas.addEventListener("pointerdown", onPointerDown);
    canvas.addEventListener("pointermove", onPointerMove);
    canvas.addEventListener("pointerup", onPointerUp);
    canvas.addEventListener("pointercancel", onPointerUp);

    rafId = requestAnimationFrame(draw);

    return () => {
      cancelAnimationFrame(rafId);
      window.removeEventListener("resize", resize);
      canvas.removeEventListener("pointerdown", onPointerDown);
      canvas.removeEventListener("pointermove", onPointerMove);
      canvas.removeEventListener("pointerup", onPointerUp);
      canvas.removeEventListener("pointercancel", onPointerUp);
    };
  }, []);

  return (
    <div className="relative flex h-[360px] w-full items-center justify-center sm:h-[440px]">
      <canvas
        ref={canvasRef}
        aria-label="Interactive Solana LST liquidity and settlement globe"
        className="h-full w-full cursor-grab touch-none active:cursor-grabbing"
      />
      <div className="pointer-events-none absolute bottom-3 right-3 rounded-[4px] border border-white/10 bg-[#090b11]/80 px-2.5 py-1 font-mono text-[10px] tracking-[0.08em] text-[#8c9bb5] uppercase">
        Drag to rotate · Live CoinGecko + Jupiter
      </div>
    </div>
  );
}
