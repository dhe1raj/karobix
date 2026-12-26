import { useEffect, useRef } from "react";

type Tone = "light" | "dark";
type TrailPoint = { x: number; y: number; life: number };
type Burst = { x: number; y: number; radius: number; life: number };
type Stream = {
  y: number;
  tilt: number;
  amp: number;
  amp2: number;
  freq: number;
  freq2: number;
  phase: number;
  speed: number;
  width: number;
  alpha: number;
  hue: 0 | 1 | 2;
};
type Packet = { stream: number; offset: number; speed: number; size: number; hue: 0 | 1 | 2 };

const TAU = Math.PI * 2;
const SEED = 0x4b464c4f; // "KFLO"

function mulberry32(seed: number) {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function clamp(value: number, min: number, max: number) {
  return Math.max(min, Math.min(max, value));
}

const PALETTE: Record<Tone, { line: [string, string, string]; alpha: [number, number, number]; packet: [string, string, string]; trail: string; halo: string }> = {
  light: {
    line: ["rgba(16,20,19,", "rgba(255,106,43,", "rgba(34,127,92,"],
    alpha: [0.075, 0.2, 0.13],
    packet: ["#e2551c", "#ff6a2b", "#227f5c"],
    trail: "255,106,43",
    halo: "255,106,43",
  },
  dark: {
    line: ["rgba(243,238,228,", "rgba(255,106,43,", "rgba(167,235,197,"],
    alpha: [0.085, 0.22, 0.15],
    packet: ["#ffb18c", "#ff6a2b", "#a7ebc5"],
    trail: "255,150,96",
    halo: "255,120,60",
  },
};

/**
 * Pointer-reactive signal flow behind the product and operations sections.
 * Streams drift across the section, bend around the pointer and carry glowing packets;
 * the pointer leaves an ember wake and click bursts. One rAF loop, paused off-screen,
 * with a single static frame for reduced motion.
 */
export default function SignalFlow({ tone = "light", className = "" }: { tone?: Tone; className?: string }) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return undefined;
    const ctx = canvas.getContext("2d", { alpha: true });
    if (!ctx) return undefined;

    const reduceMq = window.matchMedia("(prefers-reduced-motion: reduce)");
    const palette = PALETTE[tone];

    let width = 0;
    let height = 0;
    let dpr = 1;
    let frame = 0;
    let running = false;
    let visible = true;
    let staticMode = reduceMq.matches;
    let start = 0;
    let last = 0;
    let streams: Stream[] = [];
    let packets: Packet[] = [];
    const trail: TrailPoint[] = [];
    const bursts: Burst[] = [];
    let resizeObserver: ResizeObserver | null = null;
    let intersectionObserver: IntersectionObserver | null = null;

    const pointer = {
      x: 0,
      y: 0,
      sx: 0,
      sy: 0,
      vx: 0,
      vy: 0,
      active: false,
      strength: 0,
      lastTime: 0,
    };

    const build = () => {
      const rand = mulberry32(SEED + (tone === "dark" ? 97 : 0));
      const count = width < 640 ? 8 : width < 1100 ? 12 : 15;
      const span = width + 160;
      streams = Array.from({ length: count }, (_, index) => {
        const hueRoll = rand();
        return {
          y: height * ((index + 0.5 + (rand() - 0.5) * 0.34) / count),
          tilt: (rand() - 0.5) * height * 0.06,
          amp: height * (0.03 + rand() * 0.045),
          amp2: height * (0.016 + rand() * 0.03),
          freq: TAU / (span * (0.42 + rand() * 0.34)),
          freq2: TAU / (span * (0.14 + rand() * 0.12)),
          phase: rand() * TAU,
          speed: (0.32 + rand() * 0.42) * (index % 2 === 0 ? 1 : -1),
          width: 0.75 + rand() * 0.65,
          alpha: 0.72 + rand() * 0.5,
          hue: index % 7 === 3 ? 1 : hueRoll > 0.84 ? 2 : 0,
        };
      });

      packets = [];
      streams.forEach((_, index) => {
        const perStream = index < count / 2 ? 2 : 1;
        for (let n = 0; n < perStream; n++) {
          const roll = rand();
          packets.push({
            stream: index,
            offset: rand(),
            speed: 0.028 + rand() * 0.04,
            size: 1.3 + rand() * 1.5,
            hue: index % 7 === 3 ? 1 : roll > 0.78 ? 2 : roll > 0.4 ? 1 : 0,
          });
        }
      });
    };

    const pointOn = (stream: Stream, x: number, t: number): [number, number] => {
      const base = stream.y + stream.tilt * (x / Math.max(width, 1) - 0.5);
      let px = x;
      let py =
        base +
        Math.sin(x * stream.freq + t * stream.speed + stream.phase) * stream.amp +
        Math.sin(x * stream.freq2 - t * stream.speed * 0.55 + stream.phase * 1.7) * stream.amp2;

      if (pointer.strength > 0.004) {
        const dx = px - pointer.sx;
        const dy = py - pointer.sy;
        const dist = Math.hypot(dx, dy);
        const radius = clamp(width * 0.2, 170, 310);
        if (dist < radius) {
          const falloff = 1 - dist / radius;
          const ease = falloff * falloff * (3 - 2 * falloff) * pointer.strength;
          const side = dy >= 0 ? 1 : -1;
          py += side * ease * radius * 0.16;
          py += pointer.vy * ease * 2.2;
          px += pointer.vx * ease * 0.55;
        }
      }
      return [px, py];
    };

    const draw = (t: number, dt: number) => {
      ctx.clearRect(0, 0, width, height);

      for (const burst of bursts) {
        burst.radius += dt * 0.22;
        burst.life -= dt * 0.0019;
      }
      for (let i = bursts.length - 1; i >= 0; i--) if (bursts[i].life <= 0) bursts.splice(i, 1);

      for (const point of trail) point.life -= dt * 0.0019;
      while (trail.length && trail[0].life <= 0) trail.shift();

      if (pointer.strength > 0.015) {
        const radius = Math.min(width, 420) * 0.42;
        const halo = ctx.createRadialGradient(pointer.sx, pointer.sy, 0, pointer.sx, pointer.sy, radius);
        halo.addColorStop(0, `rgba(${palette.halo},${(tone === "dark" ? 0.16 : 0.11) * pointer.strength})`);
        halo.addColorStop(0.45, `rgba(${palette.halo},${0.055 * pointer.strength})`);
        halo.addColorStop(1, `rgba(${palette.halo},0)`);
        ctx.fillStyle = halo;
        ctx.fillRect(pointer.sx - radius, pointer.sy - radius, radius * 2, radius * 2);
      }

      ctx.lineCap = "round";
      ctx.lineJoin = "round";
      const step = width < 700 ? 26 : 20;

      for (const stream of streams) {
        ctx.beginPath();
        let started = false;
        for (let x = -step; x <= width + step; x += step) {
          const [px, py] = pointOn(stream, x, t);
          if (started) ctx.lineTo(px, py);
          else {
            ctx.moveTo(px, py);
            started = true;
          }
        }
        const color = palette.line[stream.hue];
        const alpha = palette.alpha[stream.hue] * stream.alpha;
        ctx.strokeStyle = `${color}${(alpha * 0.26).toFixed(3)})`;
        ctx.lineWidth = stream.width * 3.6;
        ctx.stroke();
        ctx.strokeStyle = `${color}${alpha.toFixed(3)})`;
        ctx.lineWidth = stream.width;
        ctx.stroke();
      }

      for (const packet of packets) {
        const stream = streams[packet.stream];
        if (!stream) continue;
        const u = ((packet.offset + t * packet.speed) % 1.14) - 0.07;
        if (u < -0.02 || u > 1.02) continue;
        const [px, py] = pointOn(stream, u * width, t);
        const color = palette.packet[packet.hue];
        ctx.globalAlpha = tone === "dark" ? 0.2 : 0.14;
        ctx.fillStyle = color;
        ctx.beginPath();
        ctx.arc(px, py, packet.size * 5.2, 0, TAU);
        ctx.fill();
        ctx.globalAlpha = tone === "dark" ? 0.95 : 0.82;
        ctx.beginPath();
        ctx.arc(px, py, packet.size, 0, TAU);
        ctx.fill();
        ctx.globalAlpha = 1;
      }

      if (trail.length > 1) {
        for (let i = 1; i < trail.length; i++) {
          const from = trail[i - 1];
          const to = trail[i];
          const life = Math.min(from.life, to.life);
          ctx.strokeStyle = `rgba(${palette.trail},${(life * (tone === "dark" ? 0.44 : 0.34)).toFixed(3)})`;
          ctx.lineWidth = 1.2 + life * 4.2;
          ctx.beginPath();
          ctx.moveTo(from.x, from.y);
          ctx.lineTo(to.x, to.y);
          ctx.stroke();
        }
        const head = trail[trail.length - 1];
        ctx.globalAlpha = tone === "dark" ? 0.16 : 0.1;
        ctx.fillStyle = palette.packet[1];
        ctx.beginPath();
        ctx.arc(head.x, head.y, 22, 0, TAU);
        ctx.fill();
        ctx.globalAlpha = 1;
      }

      for (const burst of bursts) {
        ctx.strokeStyle = `rgba(${palette.halo},${(burst.life * 0.42).toFixed(3)})`;
        ctx.lineWidth = 1.25;
        ctx.beginPath();
        ctx.arc(burst.x, burst.y, burst.radius, 0, TAU);
        ctx.stroke();
      }
    };

    const loop = (now: number) => {
      if (!running) return;
      if (!last) last = now;
      const dt = Math.min(48, now - last);
      last = now;
      const t = (now - start) / 1000;
      const ease = Math.min(1, dt * 0.012);
      pointer.sx += (pointer.x - pointer.sx) * ease;
      pointer.sy += (pointer.y - pointer.sy) * ease;
      pointer.strength += ((pointer.active ? 1 : 0) - pointer.strength) * Math.min(1, dt * 0.008);
      const drag = Math.pow(0.9, dt / 16.7);
      pointer.vx *= drag;
      pointer.vy *= drag;
      draw(t, dt);
      frame = requestAnimationFrame(loop);
    };

    const startLoop = () => {
      if (running || staticMode || !visible || document.hidden) return;
      running = true;
      last = 0;
      start = performance.now();
      frame = requestAnimationFrame(loop);
    };

    const stop = () => {
      running = false;
      if (frame) cancelAnimationFrame(frame);
      frame = 0;
    };

    const syncMode = () => {
      staticMode = reduceMq.matches;
      if (staticMode) {
        pointer.active = false;
        pointer.strength = 0;
        trail.length = 0;
        bursts.length = 0;
        stop();
        draw(0, 16);
      } else {
        startLoop();
      }
    };

    const resize = () => {
      const rect = canvas.getBoundingClientRect();
      const nextWidth = Math.round(rect.width);
      const nextHeight = Math.round(rect.height);
      if (nextWidth < 2 || nextHeight < 2) return;
      dpr = Math.min(window.devicePixelRatio || 1, 1.5);
      width = nextWidth;
      height = nextHeight;
      canvas.width = Math.round(width * dpr);
      canvas.height = Math.round(height * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      build();
      if (staticMode || !running) draw(0, 16);
    };

    const onPointerMove = (event: PointerEvent) => {
      if (staticMode || event.pointerType === "touch") return;
      const rect = canvas.getBoundingClientRect();
      const x = event.clientX - rect.left;
      const y = event.clientY - rect.top;
      if (x < 0 || y < 0 || x > rect.width || y > rect.height) {
        pointer.active = false;
        return;
      }
      const now = performance.now();
      const elapsed = Math.max(4, now - pointer.lastTime);
      if (!pointer.active) {
        pointer.sx = x;
        pointer.sy = y;
      } else {
        const nx = clamp(((x - pointer.x) / elapsed) * 16.7, -30, 30);
        const ny = clamp(((y - pointer.y) / elapsed) * 16.7, -30, 30);
        pointer.vx = pointer.vx * 0.68 + nx * 0.32;
        pointer.vy = pointer.vy * 0.68 + ny * 0.32;
      }
      pointer.x = x;
      pointer.y = y;
      pointer.lastTime = now;
      pointer.active = true;
      const tail = trail[trail.length - 1];
      if (!tail || Math.hypot(x - tail.x, y - tail.y) > 8) {
        trail.push({ x, y, life: 1 });
        if (trail.length > 26) trail.shift();
      }
    };

    const onPointerLeave = () => {
      pointer.active = false;
    };

    const onPointerDown = (event: PointerEvent) => {
      if (staticMode || event.pointerType === "touch") return;
      const rect = canvas.getBoundingClientRect();
      const x = event.clientX - rect.left;
      const y = event.clientY - rect.top;
      if (x < 0 || y < 0 || x > rect.width || y > rect.height) return;
      bursts.push({ x, y, radius: 8, life: 1 });
      if (bursts.length > 4) bursts.shift();
    };

    const onVisibility = () => {
      if (document.hidden) stop();
      else startLoop();
    };

    const onMotionChange = () => syncMode();

    resizeObserver = new ResizeObserver(() => resize());
    resizeObserver.observe(canvas);
    resize();
    syncMode();

    intersectionObserver = new IntersectionObserver(
      (entries) => {
        visible = entries.some((entry) => entry.isIntersecting);
        if (visible) startLoop();
        else stop();
      },
      { threshold: 0.01 },
    );
    intersectionObserver.observe(canvas);

    window.addEventListener("pointermove", onPointerMove, { passive: true });
    window.addEventListener("pointerdown", onPointerDown, { passive: true });
    document.documentElement.addEventListener("pointerleave", onPointerLeave);
    document.addEventListener("visibilitychange", onVisibility);
    reduceMq.addEventListener?.("change", onMotionChange);

    return () => {
      stop();
      resizeObserver?.disconnect();
      intersectionObserver?.disconnect();
      window.removeEventListener("pointermove", onPointerMove);
      window.removeEventListener("pointerdown", onPointerDown);
      document.documentElement.removeEventListener("pointerleave", onPointerLeave);
      document.removeEventListener("visibilitychange", onVisibility);
      reduceMq.removeEventListener?.("change", onMotionChange);
    };
  }, [tone]);

  return <canvas ref={canvasRef} className={`mk-signal-flow ${className}`} data-tone={tone} aria-hidden="true" />;
}
