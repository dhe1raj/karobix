import { useEffect, useRef } from "react";

export type FieldMode = "flow" | "attract" | "repel" | "vortex" | "idle";

type Node = {
  x: number;
  y: number;
  vx: number;
  vy: number;
  px: number;
  py: number;
  ax: number;
  ay: number;
  cluster: number;
  size: number;
  alpha: number;
  depth: number;
  hue: 0 | 1 | 2;
  phase: number;
  orbit: number;
  echo: boolean;
};

type Token = {
  offset: number;
  speed: number;
  size: number;
  trail: Array<{ x: number; y: number }>;
};

type TrailPoint = { x: number; y: number; life: number };

type Hub = {
  key: string;
  label: string;
  fx: number;
  fy: number;
  ax: number;
  ay: number;
  x: number;
  y: number;
};

const TAU = Math.PI * 2;
const SEED = 0x4b41524f; // "KARO"
const HUB_SPECS = [
  { key: "floor", label: "FLOOR", fx: 0.1, fy: 0.72 },
  { key: "kitchen", label: "KITCHEN", fx: 0.35, fy: 0.22 },
  { key: "counter", label: "COUNTER", fx: 0.58, fy: 0.83 },
  { key: "owner", label: "OWNER", fx: 0.93, fy: 0.24 },
];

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

function smooth(t: number) {
  const c = clamp(t, 0, 1);
  return c * c * (3 - 2 * c);
}

/**
 * KAROBIX "service field": a seeded, pointer-reactive network of operating nodes.
 * Four soft clusters represent the floor, kitchen, counter and owner. Order tokens
 * travel the pass between them, and the pointer reshapes a broad area of the field.
 *
 * - Canvas 2D, one rAF loop, no React re-renders while live.
 * - Spatial grid keeps connection checks local.
 * - Pauses off-screen and when the tab is hidden.
 * - Static one-frame render for reduced motion, coarse pointers and narrow screens.
 */
export default function HeroField({ className = "", mode = "flow" }: { className?: string; mode?: FieldMode }) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const modeRef = useRef<FieldMode>(mode);

  useEffect(() => {
    modeRef.current = mode;
    if (canvasRef.current) canvasRef.current.dataset.mode = mode;
  }, [mode]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return undefined;
    const ctx = canvas.getContext("2d", { alpha: true });
    if (!ctx) return undefined;
    const host = (canvas.parentElement as HTMLElement | null) ?? canvas;

    const reduceMq = window.matchMedia("(prefers-reduced-motion: reduce)");
    const fineMq = window.matchMedia("(pointer: fine)");

    let nodes: Node[] = [];
    let tokens: Token[] = [];
    let hubs: Hub[] = [];
    let trail: TrailPoint[] = [];
    let width = 0;
    let height = 0;
    let dpr = 1;
    let frame = 0;
    let running = false;
    let visible = true;
    let staticMode = true;
    let start = 0;
    let last = 0;
    let densityScale = 1;
    let qualityStep = 0;
    let avgDelta = 16.7;
    let sampleFrames = 0;
    let linkDistance = 122;
    let influenceRadius = 320;
    let resizeObserver: ResizeObserver | null = null;
    let intersectionObserver: IntersectionObserver | null = null;

    const pointer = {
      x: 0,
      y: 0,
      sx: 0,
      sy: 0,
      vx: 0,
      vy: 0,
      rawX: 0,
      rawY: 0,
      rawTime: 0,
      lastMove: 0,
      active: false,
      strength: 0,
      target: 0,
      burst: 0,
    };

    const buildScene = () => {
      const rand = mulberry32(SEED + qualityStep * 977);
      hubs = HUB_SPECS.map((spec) => ({
        ...spec,
        ax: spec.fx * width,
        ay: spec.fy * height,
        x: spec.fx * width,
        y: spec.fy * height,
      }));

      linkDistance = clamp(width * 0.108, 116, 168);
      influenceRadius = clamp(width * 0.28, 310, 420);
      const desired = Math.round((width * height) / 4200);
      const cap = width < 700 ? 104 : width < 1000 ? 170 : width > 1800 ? 310 : 280;
      const count = Math.round(clamp(desired, 90, cap) * densityScale);

      const next: Node[] = [];
      for (let i = 0; i < count; i++) {
        const wanderer = i % 5 === 0;
        const cluster = wanderer ? -1 : i % 4;
        const spread = 0.58 + rand() * 0.95;
        const gx = (rand() + rand() + rand() - 1.5) * 0.98;
        const gy = (rand() + rand() + rand() - 1.5) * 0.98;
        const hub = hubs[cluster >= 0 ? cluster : i % 4];
        const ax = wanderer
          ? width * (0.03 + rand() * 0.94)
          : clamp(hub.ax + gx * width * 0.18 * spread, -20, width + 20);
        const ay = wanderer
          ? height * (0.05 + rand() * 0.9)
          : clamp(hub.ay + gy * height * 0.24 * spread, -20, height + 20);
        const x = clamp(ax + (rand() - 0.5) * 26, -24, width + 24);
        const y = clamp(ay + (rand() - 0.5) * 26, -24, height + 24);
        const hueRoll = rand();
        next.push({
          x,
          y,
          vx: 0,
          vy: 0,
          px: x,
          py: y,
          ax,
          ay,
          cluster,
          size: 0.82 + rand() * 1.5 + (rand() > 0.9 ? 0.7 : 0),
          alpha: 0.4 + rand() * 0.5,
          depth: 0.42 + rand() * 0.58,
          hue: hueRoll > 0.93 ? 2 : hueRoll > 0.72 ? 1 : 0,
          phase: rand() * TAU,
          orbit: rand() > 0.5 ? 1 : -1,
          echo: i % 4 === 0,
        });
      }
      nodes = next;
      tokens = Array.from({ length: 7 }, (_, i) => ({
        offset: (i / 7) * 3 + rand() * 0.22,
        speed: 0.24 + rand() * 0.12,
        size: 2.4 + rand() * 1.2,
        trail: [],
      }));
      trail = [];
      canvas.dataset.nodes = String(nodes.length);
      canvas.dataset.quality = String(qualityStep);
      canvas.dataset.radius = String(Math.round(influenceRadius));
    };

    const resize = () => {
      const rect = canvas.getBoundingClientRect();
      if (rect.width < 1 || rect.height < 1) return;
      width = rect.width;
      height = rect.height;
      const nextStatic = reduceMq.matches || !fineMq.matches || width < 900;
      staticMode = nextStatic;
      dpr = Math.min(window.devicePixelRatio || 1, staticMode ? 1.25 : 1.5);
      canvas.width = Math.round(width * dpr);
      canvas.height = Math.round(height * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      canvas.dataset.field = staticMode ? "static" : "live";
      canvas.dataset.mode = modeRef.current;
      if (!staticMode) {
        pointer.x = pointer.sx = width * 0.7;
        pointer.y = pointer.sy = height * 0.48;
        pointer.rawX = pointer.x;
        pointer.rawY = pointer.y;
      }
      buildScene();
      if (staticMode) draw(0, 1, true);
    };

    const hubPosition = (hub: Hub, t: number) => {
      hub.x = hub.ax + Math.sin(t * 0.00016 + hub.fx * 9) * width * 0.016;
      hub.y = hub.ay + Math.cos(t * 0.00013 + hub.fy * 7) * height * 0.03;
    };

    const drawTokenPath = (t: number) => {
      ctx.save();
      ctx.setLineDash([1.5, 7]);
      ctx.lineDashOffset = -t * 0.012;
      ctx.lineWidth = 1;
      for (let seg = 0; seg < 3; seg++) {
        const a = hubs[seg];
        const b = hubs[seg + 1];
        const mx = (a.x + b.x) / 2;
        const my = (a.y + b.y) / 2;
        const dx = b.x - a.x;
        const dy = b.y - a.y;
        const arch = seg === 1 ? -1 : 1;
        const cx = mx - dy * 0.12 * arch;
        const cy = my + dx * 0.12 * arch;
        ctx.beginPath();
        ctx.moveTo(a.x, a.y);
        ctx.quadraticCurveTo(cx, cy, b.x, b.y);
        ctx.strokeStyle = "rgba(255, 128, 74, 0.3)";
        ctx.stroke();
      }
      ctx.restore();
    };

    const drawHub = (hub: Hub, t: number) => {
      const pulse = staticMode ? 0.5 : 0.5 + 0.5 * Math.sin(t * 0.0017 + hub.fx * 8);
      ctx.beginPath();
      ctx.arc(hub.x, hub.y, 9 + pulse * 5, 0, TAU);
      ctx.strokeStyle = `rgba(255, 112, 56, ${0.1 + pulse * 0.08})`;
      ctx.lineWidth = 1;
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(hub.x, hub.y, 3, 0, TAU);
      ctx.fillStyle = "rgba(255, 112, 56, 0.78)";
      ctx.fill();
      if (width >= 980) {
        ctx.font = "500 9px ui-monospace, 'Cascadia Mono', Consolas, monospace";
        ctx.fillStyle = "rgba(236, 229, 216, 0.48)";
        ctx.fillText(hub.label, hub.x + 13, hub.y - 9);
        ctx.fillStyle = "rgba(255, 132, 80, 0.72)";
        ctx.fillText("0" + (hubs.indexOf(hub) + 1), hub.x + 13, hub.y + 11);
      }
    };

    const drawConnections = (t: number, activeMode: FieldMode) => {
      const cell = linkDistance;
      const bins = new Map<number, number[]>();
      const offset = 8192;
      const keyOf = (cx: number, cy: number) => cx * 20000 + cy + offset;
      for (let i = 0; i < nodes.length; i++) {
        const n = nodes[i];
        const cx = Math.floor(n.x / cell);
        const cy = Math.floor(n.y / cell);
        if (cx < -2 || cy < -2 || cx > Math.ceil(width / cell) + 2 || cy > Math.ceil(height / cell) + 2) continue;
        const key = keyOf(cx, cy);
        const bucket = bins.get(key);
        if (bucket) bucket.push(i);
        else bins.set(key, [i]);
      }
      const degree = new Uint8Array(nodes.length);
      const strength = pointer.target > 0 && activeMode !== "idle" ? pointer.strength : 0;
      const R = influenceRadius;
      const live = !staticMode;
      ctx.lineCap = "round";

      for (let i = 0; i < nodes.length; i++) {
        const a = nodes[i];
        if (degree[i] >= 6) continue;
        const cx = Math.floor(a.x / cell);
        const cy = Math.floor(a.y / cell);
        for (let ox = -1; ox <= 1; ox++) {
          for (let oy = -1; oy <= 1; oy++) {
            const bucket = bins.get(keyOf(cx + ox, cy + oy));
            if (!bucket) continue;
            for (let bIndex = 0; bIndex < bucket.length; bIndex++) {
              const j = bucket[bIndex];
              if (j <= i) continue;
              const b = nodes[j];
              if (degree[i] >= 6 || degree[j] >= 6) continue;
              const dx = b.x - a.x;
              const dy = b.y - a.y;
              const d2 = dx * dx + dy * dy;
              if (d2 > linkDistance * linkDistance) continue;
              const d = Math.sqrt(d2);
              degree[i]++;
              degree[j]++;
              let alpha = (1 - d / linkDistance) * 0.27 * (0.55 + (a.depth + b.depth) * 0.34);
              let hot = 0;
              if (live && strength > 0.01) {
                const mx = (a.x + b.x) * 0.5 - pointer.sx;
                const my = (a.y + b.y) * 0.5 - pointer.sy;
                const pd = Math.hypot(mx, my);
                if (pd < R) {
                  hot = smooth(1 - pd / R) * strength;
                  alpha += hot * 0.38;
                }
              }
              let color: string;
              if (hot > 0.2 && (activeMode === "flow" || activeMode === "vortex" || activeMode === "attract")) {
                color = `rgba(255, 136, 82, ${clamp(alpha * 1.35, 0, 0.82)})`;
              } else if (a.hue === 1 || b.hue === 1) {
                color = `rgba(238, 164, 120, ${clamp(alpha * 1.32, 0, 0.68)})`;
              } else if (a.hue === 2 || b.hue === 2) {
                color = `rgba(170, 235, 201, ${clamp(alpha * 1.28, 0, 0.64)})`;
              } else {
                color = `rgba(231, 224, 211, ${clamp(alpha, 0, 0.68)})`;
              }
              ctx.beginPath();
              ctx.moveTo(a.x, a.y);
              ctx.lineTo(b.x, b.y);
              ctx.lineWidth = hot > 0.2 ? 1.2 : 0.76;
              ctx.strokeStyle = color;
              ctx.stroke();
            }
          }
        }
      }
      void t;
    };

    const drawTokens = (t: number) => {
      const liveTime = staticMode ? 0 : (t - start) * 0.001;
      for (let index = 0; index < tokens.length; index++) {
        const token = tokens[index];
        const raw = token.offset + liveTime * token.speed * 0.9;
        const p = ((raw % 3) + 3) % 3;
        const seg = Math.min(2, Math.floor(p));
        const u = p - seg;
        const a = hubs[seg];
        const b = hubs[seg + 1];
        const dx = b.x - a.x;
        const dy = b.y - a.y;
        const mx = (a.x + b.x) / 2;
        const my = (a.y + b.y) / 2;
        const arch = seg === 1 ? -1 : 1;
        const cx = mx - dy * 0.12 * arch;
        const cy = my + dx * 0.12 * arch;
        const inv = 1 - u;
        let x = inv * inv * a.x + 2 * inv * u * cx + u * u * b.x;
        let y = inv * inv * a.y + 2 * inv * u * cy + u * u * b.y;

        if (!staticMode && pointer.active && modeRef.current !== "idle") {
          const tx = x - pointer.sx;
          const ty = y - pointer.sy;
          const dist = Math.hypot(tx, ty) || 1;
          const reach = influenceRadius * 0.55;
          if (dist < reach) {
            const push = (1 - dist / reach) * 16 * pointer.strength;
            const dir = modeRef.current === "attract" ? -1 : 1;
            x += (tx / dist) * push * dir;
            y += (ty / dist) * push * dir;
          }
        }

        if (!staticMode) {
          token.trail.push({ x, y });
          if (token.trail.length > 14) token.trail.shift();
          for (let k = 0; k < token.trail.length - 1; k++) {
            const age = k / token.trail.length;
            ctx.beginPath();
            ctx.moveTo(token.trail[k].x, token.trail[k].y);
            ctx.lineTo(token.trail[k + 1].x, token.trail[k + 1].y);
            ctx.strokeStyle = `rgba(255, 136, 82, ${age * 0.5})`;
            ctx.lineWidth = 1.45;
            ctx.stroke();
          }
        }

        ctx.beginPath();
        ctx.arc(x, y, token.size * 3.4, 0, TAU);
        ctx.fillStyle = "rgba(255, 112, 56, 0.14)";
        ctx.fill();
        ctx.beginPath();
        ctx.arc(x, y, token.size, 0, TAU);
        ctx.fillStyle = "rgba(255, 153, 101, 0.95)";
        ctx.fill();
        ctx.beginPath();
        ctx.arc(x, y, token.size * 0.42, 0, TAU);
        ctx.fillStyle = "rgba(255, 244, 229, 0.95)";
        ctx.fill();
      }
    };

    const drawPointer = (t: number, activeMode: FieldMode) => {
      if (staticMode) return;
      const strength = pointer.strength;
      if (strength < 0.01) return;

      const glowRadius = influenceRadius * 0.92;
      const glow = ctx.createRadialGradient(pointer.sx, pointer.sy, 0, pointer.sx, pointer.sy, glowRadius);
      const glowAlpha = activeMode === "idle" ? 0.07 : 0.24;
      glow.addColorStop(0, `rgba(255, 112, 56, ${glowAlpha * strength})`);
      glow.addColorStop(0.45, `rgba(255, 112, 56, ${glowAlpha * 0.28 * strength})`);
      glow.addColorStop(1, "rgba(255, 112, 56, 0)");
      ctx.fillStyle = glow;
      ctx.beginPath();
      ctx.arc(pointer.sx, pointer.sy, glowRadius, 0, TAU);
      ctx.fill();

      if (activeMode !== "idle") {
        ctx.save();
        ctx.setLineDash([2, 7]);
        ctx.beginPath();
        ctx.arc(pointer.sx, pointer.sy, influenceRadius * 0.74, 0, TAU);
        ctx.strokeStyle = `rgba(255, 143, 94, ${0.2 * strength})`;
        ctx.lineWidth = 1;
        ctx.stroke();
        ctx.restore();

        const spin = activeMode === "vortex" ? t * 0.0026 : activeMode === "flow" ? t * 0.0006 : 0;
        for (let i = 0; i < 2; i++) {
          const radius = 31 + i * 13;
          ctx.beginPath();
          const arc = activeMode === "repel" ? 1.1 : activeMode === "attract" ? 1.7 : 2.2;
          ctx.arc(pointer.sx, pointer.sy, radius, spin + i * 2.1, spin + i * 2.1 + arc + strength * 1.1);
          ctx.strokeStyle = `rgba(255, 160, 112, ${(0.46 - i * 0.13) * strength})`;
          ctx.lineWidth = 1.35;
          ctx.stroke();
        }
        const dx = pointer.vx;
        const dy = pointer.vy;
        if (activeMode === "flow" && (Math.abs(dx) > 0.4 || Math.abs(dy) > 0.4)) {
          const mag = Math.hypot(dx, dy) || 1;
          const len = 26 + Math.min(34, mag * 2.2);
          ctx.beginPath();
          ctx.moveTo(pointer.sx - (dx / mag) * len, pointer.sy - (dy / mag) * len);
          ctx.lineTo(pointer.sx, pointer.sy);
          ctx.strokeStyle = `rgba(255, 160, 112, ${0.35 * strength})`;
          ctx.lineWidth = 1.4;
          ctx.stroke();
        }
        ctx.beginPath();
        ctx.arc(pointer.sx, pointer.sy, 3.4, 0, TAU);
        ctx.fillStyle = `rgba(255, 244, 230, ${0.88 * strength})`;
        ctx.fill();
        ctx.beginPath();
        ctx.arc(pointer.sx, pointer.sy, 8.5, 0, TAU);
        ctx.strokeStyle = `rgba(255, 138, 86, ${0.5 * strength})`;
        ctx.lineWidth = 1;
        ctx.stroke();
      }

      if (pointer.burst > 0.01) {
        const ringRadius = 48 + (1 - pointer.burst) * 185;
        ctx.beginPath();
        ctx.arc(pointer.sx, pointer.sy, ringRadius, 0, TAU);
        ctx.strokeStyle = `rgba(255, 160, 112, ${pointer.burst * 0.42})`;
        ctx.lineWidth = 1.4;
        ctx.stroke();
      }

      if (trail.length > 1) {
        for (let i = 1; i < trail.length; i++) {
          const a = trail[i - 1];
          const b = trail[i];
          ctx.beginPath();
          ctx.moveTo(a.x, a.y);
          ctx.lineTo(b.x, b.y);
          ctx.strokeStyle = `rgba(255, 132, 78, ${Math.max(0, b.life) * 0.23})`;
          ctx.lineWidth = 1.3;
          ctx.stroke();
        }
      }
    };

    const draw = (now: number, delta = 1, still = false) => {
      if (width < 1 || height < 1) return;
      const live = !still && !staticMode;
      const t = live ? now - start : 12400;
      const activeMode = modeRef.current;
      canvas.dataset.mode = activeMode;
      ctx.clearRect(0, 0, width, height);

      for (const hub of hubs) hubPosition(hub, t);

      // Pointer state interpolation. Momentum and strength keep their own decay.
      if (live) {
        if (pointer.active) {
          pointer.sx += (pointer.x - pointer.sx) * Math.min(1, 0.24 * delta);
          pointer.sy += (pointer.y - pointer.sy) * Math.min(1, 0.24 * delta);
        } else {
          pointer.sx += (width * 0.69 - pointer.sx) * 0.012 * delta;
          pointer.sy += (height * 0.46 - pointer.sy) * 0.012 * delta;
        }
        pointer.strength += (pointer.target - pointer.strength) * Math.min(1, 0.11 * delta);
        if (pointer.strength < 0.002 && pointer.target === 0) pointer.strength = 0;
        if (now - pointer.lastMove > 70) {
          pointer.vx *= Math.pow(0.86, delta);
          pointer.vy *= Math.pow(0.86, delta);
        }
        pointer.burst *= Math.pow(0.88, delta);
        if (pointer.burst < 0.005) pointer.burst = 0;

        for (const point of trail) point.life -= 0.02 * delta;
        trail = trail.filter((point) => point.life > 0.02);
      }

      const R = influenceRadius;
      const liveStrength = live && activeMode !== "idle" ? pointer.strength : 0;

      // Draw faint connection paths between stations before the edges.
      drawTokenPath(t);

      // Connections use current positions. Spatial bins keep this local.
      drawConnections(t, activeMode);

      // Move nodes and draw them.
      for (const node of nodes) {
        node.px = node.x;
        node.py = node.y;

        if (!still) {
          let ax = (node.ax - node.x) * 0.00125;
          let ay = (node.ay - node.y) * 0.00125;
          // Slow service-floor current around each anchor.
          ax += -(node.y - node.ay) * 0.00034 * node.orbit;
          ay += (node.x - node.ax) * 0.00034 * node.orbit;
          ax += Math.sin(t * 0.00032 + node.phase) * 0.012;
          ay += Math.cos(t * 0.00027 + node.phase * 1.7) * 0.010;

          let damping = 0.976;
          let nearPointer = 0;
          let pointerX = 0;
          let pointerY = 0;

          if (liveStrength > 0.008) {
            const dx = node.x - pointer.sx;
            const dy = node.y - pointer.sy;
            const dist = Math.hypot(dx, dy) || 1;
            if (dist < R) {
              const f = smooth(1 - dist / R) * liveStrength;
              const ux = dx / dist;
              const uy = dy / dist;
              const tx = -uy;
              const ty = ux;
              nearPointer = f;

              if (activeMode === "attract") {
                ax += -ux * f * 1.05 - uy * f * 0.48;
                ay += -uy * f * 1.05 + ux * f * 0.48;
                damping = 0.948;
              } else if (activeMode === "repel") {
                const wave = 1 + 0.32 * Math.sin(dist * 0.036 - t * 0.0045);
                ax += ux * f * 1.36 * wave + tx * f * 0.18;
                ay += uy * f * 1.36 * wave + ty * f * 0.18;
                damping = 0.952;
              } else if (activeMode === "flow") {
                ax += pointer.vx * f * 0.07 + tx * f * 0.43 - ux * f * 0.11;
                ay += pointer.vy * f * 0.07 + ty * f * 0.43 - uy * f * 0.11;
                damping = 0.948;
              } else if (activeMode === "vortex") {
                ax += tx * f * 1.58 - ux * f * 0.24;
                ay += ty * f * 1.58 - uy * f * 0.24;
                damping = 0.95;
              }

              if (pointer.burst > 0.01) {
                ax += ux * f * pointer.burst * 2.1;
                ay += uy * f * pointer.burst * 2.1;
              }
              pointerX = ux;
              pointerY = uy;
            }
          }

          node.vx = (node.vx + ax * delta) * Math.pow(damping, delta);
          node.vy = (node.vy + ay * delta) * Math.pow(damping, delta);
          const speed = Math.hypot(node.vx, node.vy);
          const maxSpeed = liveStrength > 0.05 ? 15 : 3.2;
          if (speed > maxSpeed) {
            node.vx = (node.vx / speed) * maxSpeed;
            node.vy = (node.vy / speed) * maxSpeed;
          }
          node.x += node.vx * delta;
          node.y += node.vy * delta;
          // Soft bounds keep particles available for re-entry.
          if (node.x < -40) node.vx += 0.3;
          if (node.x > width + 40) node.vx -= 0.3;
          if (node.y < -40) node.vy += 0.3;
          if (node.y > height + 40) node.vy -= 0.3;

          if (nearPointer > 0.12) {
            void pointerX;
            void pointerY;
          }
        }

        // Motion echo for selected nodes (depth cue, not a permanent trail).
        if (live && node.echo) {
          const ex = node.px - node.vx * 3.2;
          const ey = node.py - node.vy * 3.6;
          ctx.beginPath();
          ctx.arc(ex, ey, node.size * 0.72, 0, TAU);
          ctx.fillStyle = `rgba(236, 229, 216, ${node.alpha * 0.18})`;
          ctx.fill();
        }

        let boost = 0;
        if (liveStrength > 0.01) {
          const pd = Math.hypot(node.x - pointer.sx, node.y - pointer.sy);
          if (pd < R) boost = smooth(1 - pd / R) * liveStrength;
        }
        const radius = node.size * (1 + boost * 0.55);
        if (boost > 0.08) {
          ctx.beginPath();
          ctx.arc(node.x, node.y, radius * 5.6, 0, TAU);
          ctx.fillStyle = `rgba(255, 118, 62, ${boost * 0.2})`;
          ctx.fill();
        }
        ctx.beginPath();
        ctx.arc(node.x, node.y, radius, 0, TAU);
        if (boost > 0.32) {
          ctx.fillStyle = `rgba(255, 177, 128, ${clamp(node.alpha + boost * 0.4, 0, 1)})`;
        } else if (node.hue === 1) {
          ctx.fillStyle = `rgba(243, 163, 118, ${node.alpha})`;
        } else if (node.hue === 2) {
          ctx.fillStyle = `rgba(170, 235, 201, ${node.alpha * 0.9})`;
        } else {
          ctx.fillStyle = `rgba(238, 232, 220, ${node.alpha})`;
        }
        ctx.fill();
      }

      // Hub markers sit on top of the cluster.
      for (const hub of hubs) drawHub(hub, t);
      // Order tokens travel across stations.
      drawTokens(t);
      // Pointer halo, influence ring, wake and burst render above the network.
      drawPointer(t, activeMode);
    };

    const tick = (now: number) => {
      if (!running) return;
      const rawDelta = Math.min(40, now - last || 16.7);
      last = now;
      const delta = clamp(rawDelta / 16.667, 0.4, 2.2);

      // Adaptive quality: if sustained frame time is slow, thin the node set.
      avgDelta = avgDelta * 0.94 + rawDelta * 0.06;
      sampleFrames++;
      if (sampleFrames >= 110 && qualityStep < 2 && avgDelta > 26 && nodes.length > 120) {
        sampleFrames = 0;
        qualityStep++;
        densityScale = Math.max(0.55, densityScale * 0.82);
        buildScene();
      }

      draw(now, delta);
      canvas.dataset.fps = String(Math.round(1000 / Math.max(avgDelta, 1)));
      frame = requestAnimationFrame(tick);
    };

    const stop = () => {
      running = false;
      if (frame) cancelAnimationFrame(frame);
      frame = 0;
    };

    const startLoop = () => {
      if (running || staticMode || !visible || document.hidden) return;
      running = true;
      last = performance.now();
      start = last;
      frame = requestAnimationFrame(tick);
    };

    const syncMode = () => {
      const shouldBeStatic = reduceMq.matches || !fineMq.matches || width < 900;
      if (shouldBeStatic === staticMode) {
        if (staticMode) draw(0, 1, true);
        else startLoop();
        return;
      }
      staticMode = shouldBeStatic;
      canvas.dataset.field = staticMode ? "static" : "live";
      pointer.target = 0;
      pointer.active = false;
      pointer.strength = 0;
      pointer.vx = 0;
      pointer.vy = 0;
      pointer.burst = 0;
      trail = [];
      if (staticMode) {
        stop();
        draw(0, 1, true);
      } else {
        startLoop();
      }
    };

    const inside = (x: number, y: number) => x > -24 && y > -24 && x < width + 24 && y < height + 24;

    const onPointerMove = (event: PointerEvent) => {
      if (staticMode || event.pointerType === "touch") return;
      const rect = canvas.getBoundingClientRect();
      const x = event.clientX - rect.left;
      const y = event.clientY - rect.top;
      if (!inside(x, y)) {
        pointer.target = 0;
        pointer.active = false;
        return;
      }
      const now = performance.now();
      const dt = Math.max(4, now - pointer.rawTime);
      if (pointer.active && dt < 120) {
        const vx = clamp(((x - pointer.rawX) / dt) * 16.7, -42, 42);
        const vy = clamp(((y - pointer.rawY) / dt) * 16.7, -42, 42);
        pointer.vx += (vx - pointer.vx) * 0.34;
        pointer.vy += (vy - pointer.vy) * 0.34;
      }
      if (!pointer.active) {
        pointer.sx = x;
        pointer.sy = y;
      }
      pointer.rawX = x;
      pointer.rawY = y;
      pointer.rawTime = now;
      pointer.lastMove = now;
      pointer.x = x;
      pointer.y = y;
      pointer.active = true;
      pointer.target = 1;
      if (modeRef.current !== "idle" && Math.hypot(x - (trail[trail.length - 1]?.x ?? -999), y - (trail[trail.length - 1]?.y ?? -999)) > 7) {
        trail.push({ x, y, life: 1 });
        if (trail.length > 42) trail.shift();
      }
    };

    const onPointerLeave = () => {
      pointer.target = 0;
      pointer.active = false;
    };

    const onPointerDown = (event: PointerEvent) => {
      if (staticMode || event.pointerType === "touch") return;
      const rect = canvas.getBoundingClientRect();
      const x = event.clientX - rect.left;
      const y = event.clientY - rect.top;
      if (!inside(x, y)) return;
      pointer.sx = x;
      pointer.sy = y;
      pointer.burst = 1;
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
    fineMq.addEventListener?.("change", onMotionChange);

    return () => {
      stop();
      resizeObserver?.disconnect();
      intersectionObserver?.disconnect();
      window.removeEventListener("pointermove", onPointerMove);
      window.removeEventListener("pointerdown", onPointerDown);
      document.documentElement.removeEventListener("pointerleave", onPointerLeave);
      document.removeEventListener("visibilitychange", onVisibility);
      reduceMq.removeEventListener?.("change", onMotionChange);
      fineMq.removeEventListener?.("change", onMotionChange);
    };
  }, []);

  return <canvas ref={canvasRef} className={`mk-hero-field ${className}`} aria-hidden="true" />;
}
