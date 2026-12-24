"use client";

import { useEffect, useRef } from "react";

type Flake = { x: number; y: number; r: number; speed: number; phase: number; driftSpeed: number; drift: number };

const BUCKET_WIDTH = 3;
const MAX_PILE = 70;
const MELT_RADIUS = 50;
const MELT_RATE = 1.6;
// How much taller a bucket may stand over its neighbor before snow avalanches off it.
const ANGLE_OF_REPOSE = 2.2;
const SETTLE_PASSES = 3;

/** Falling snow that piles up at the bottom of the viewport; the pointer melts it. */
export function ChristmasSnow() {
  const canvasRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;

    const canvas = canvasRef.current;
    const ctx = canvas?.getContext("2d");
    if (!canvas || !ctx) return;

    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    let width = 0;
    let height = 0;
    let pile = new Float32Array(0);
    let flakes: Flake[] = [];
    const pointer = { x: -1000, y: -1000 };

    function spawnFlake(randomY: boolean): Flake {
      return {
        x: Math.random() * width,
        y: randomY ? Math.random() * height : -10,
        r: 1.2 + Math.random() * 2.3,
        speed: 18 + Math.random() * 34,
        phase: Math.random() * Math.PI * 2,
        driftSpeed: 0.6 + Math.random() * 1,
        drift: 10 + Math.random() * 20,
      };
    }

    function resize() {
      width = window.innerWidth;
      height = window.innerHeight;
      canvas!.width = width * dpr;
      canvas!.height = height * dpr;
      canvas!.style.width = `${width}px`;
      canvas!.style.height = `${height}px`;
      ctx!.setTransform(dpr, 0, 0, dpr, 0, 0);

      const previous = pile;
      pile = new Float32Array(Math.ceil(width / BUCKET_WIDTH) + 1);
      pile.set(previous.subarray(0, Math.min(previous.length, pile.length)));

      const count = Math.min(140, Math.max(40, Math.round(width / 14)));
      flakes = Array.from({ length: count }, () => spawnFlake(true));
    }

    function settle() {
      for (let pass = 0; pass < SETTLE_PASSES; pass++) {
        for (let i = 0; i < pile.length - 1; i++) {
          const diff = pile[i] - pile[i + 1];
          const excess = Math.abs(diff) - ANGLE_OF_REPOSE;
          if (excess <= 0) continue;
          const move = (excess / 2) * Math.sign(diff);
          pile[i] -= move;
          pile[i + 1] += move;
        }
      }
    }

    function meltNear(x: number, y: number) {
      const from = Math.max(0, Math.floor((x - MELT_RADIUS) / BUCKET_WIDTH));
      const to = Math.min(pile.length - 1, Math.ceil((x + MELT_RADIUS) / BUCKET_WIDTH));
      for (let i = from; i <= to; i++) {
        if (pile[i] <= 0) continue;
        const dist = Math.abs(i * BUCKET_WIDTH - x);
        if (dist > MELT_RADIUS || Math.abs(height - pile[i] - y) > 60) continue;
        pile[i] = Math.max(0, pile[i] - MELT_RATE * (1 - dist / MELT_RADIUS));
      }
    }

    function handlePointer(e: PointerEvent) {
      pointer.x = e.clientX;
      pointer.y = e.clientY;
    }
    function handlePointerLeave() {
      pointer.x = -1000;
      pointer.y = -1000;
    }
    function handleVisibility() {
      if (!document.hidden) {
        last = performance.now();
        raf = requestAnimationFrame(tick);
      } else {
        cancelAnimationFrame(raf);
      }
    }

    let last = performance.now();
    let raf = 0;

    function tick(now: number) {
      const dt = Math.min(0.05, (now - last) / 1000);
      last = now;

      ctx!.clearRect(0, 0, width, height);
      if (pointer.y > 0) meltNear(pointer.x, pointer.y);

      ctx!.fillStyle = "rgba(241, 233, 216, 0.85)";
      for (const flake of flakes) {
        flake.y += flake.speed * dt;
        flake.phase += flake.driftSpeed * dt;
        const x = flake.x + Math.sin(flake.phase) * flake.drift;
        const bucket = Math.min(pile.length - 1, Math.max(0, Math.round(x / BUCKET_WIDTH)));
        const groundY = height - pile[bucket];

        if (flake.y + flake.r >= groundY) {
          if (pile[bucket] < MAX_PILE) {
            pile[bucket] = Math.min(MAX_PILE, pile[bucket] + flake.r * 1.4);
          }
          flake.y = -10;
          flake.x = Math.random() * width;
          continue;
        }

        ctx!.beginPath();
        ctx!.arc(x, flake.y, flake.r, 0, Math.PI * 2);
        ctx!.fill();
      }

      settle();

      ctx!.fillStyle = "rgba(241, 233, 216, 0.92)";
      ctx!.beginPath();
      ctx!.moveTo(0, height);
      ctx!.lineTo(0, height - pile[0]);
      for (let i = 1; i < pile.length; i++) {
        const prevX = (i - 1) * BUCKET_WIDTH;
        const prevY = height - pile[i - 1];
        const curX = i * BUCKET_WIDTH;
        const curY = height - pile[i];
        ctx!.quadraticCurveTo(prevX, prevY, (prevX + curX) / 2, (prevY + curY) / 2);
      }
      ctx!.lineTo(width, height - pile[pile.length - 1]);
      ctx!.lineTo(width, height);
      ctx!.closePath();
      ctx!.fill();

      raf = requestAnimationFrame(tick);
    }

    resize();
    raf = requestAnimationFrame(tick);
    window.addEventListener("resize", resize);
    window.addEventListener("pointermove", handlePointer, { passive: true });
    window.addEventListener("pointerleave", handlePointerLeave);
    document.addEventListener("visibilitychange", handleVisibility);

    return () => {
      cancelAnimationFrame(raf);
      window.removeEventListener("resize", resize);
      window.removeEventListener("pointermove", handlePointer);
      window.removeEventListener("pointerleave", handlePointerLeave);
      document.removeEventListener("visibilitychange", handleVisibility);
    };
  }, []);

  return <canvas ref={canvasRef} aria-hidden className="pointer-events-none fixed inset-0 z-40" />;
}
