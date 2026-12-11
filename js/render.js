// Drawing code. Reads state from simulation.js and effects from effects.js.

// True only when sprites.js loaded and every SVG is ready. Otherwise the original vector drawing is used.
function useSprites() { return typeof spritesReady === 'function' && spritesReady(); }

let showOrbits = true;

// Orbit paths: the same ellipse placePlanet() moves each planet along.
function drawOrbits(w, h, intro) {
  const sel = typeof inspected !== 'undefined' ? inspected : null;
  ctx.save();
  ctx.lineWidth = 1;
  ctx.setLineDash([2, 6]);
  for (const p of bodies) {
    if (p.type !== 'planet' || !p.orbit || !p.orbit.star || p.orbit.star.dead) continue;
    const o = p.orbit;
    const picked = sel === p || sel === o.star;
    const rgb = o.star.type === 'blackhole' ? '224, 150, 80' : '236, 230, 214';
    ctx.strokeStyle = `rgba(${rgb}, ${(picked ? 0.4 : 0.11) * intro})`;
    ctx.beginPath();
    for (let i = 0; i <= 72; i++) {
      const a = (i / 72) * Math.PI * 2;
      const d = o.r0 * (1 + o.ecc * Math.cos(a));
      const x = (o.star.x + Math.cos(a) * d) * w;
      const y = (o.star.y + Math.sin(a) * d) * h;
      if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
    }
    ctx.stroke();
  }
  ctx.restore();
}

function drawBang(w, h, p) {
  p = clamp01(p);
  ctx.fillStyle = VOID;
  ctx.fillRect(0, 0, w, h);
  const cx = w / 2, cy = h / 2;

  // Stage 1: the singularity flares
  if (p < 0.15) {
    const flare = clamp01(p / 0.15);
    ctx.fillStyle = `rgba(236, 230, 214, ${0.6 * (1 - flare)})`;
    ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = `rgba(236, 230, 214, ${0.4 + 0.6 * flare})`;
    ctx.beginPath();
    ctx.arc(cx, cy, 2 + 18 * flare, 0, Math.PI * 2);
    ctx.fill();
  }

  // Stage 2: the shockwave expands outward
  if (p >= 0.12) {
    const q = clamp01((p - 0.12) / 0.88);
    ctx.strokeStyle = `rgba(224, 112, 58, ${0.7 * (1 - q)})`;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(cx, cy, easeOut(q) * Math.max(w, h) * 0.75, 0, Math.PI * 2);
    ctx.stroke();
  }

  // Stage 3: matter spreads out into its places in the sky
  const spread = easeOut(clamp01((p - 0.12) / 0.7));
  const fadeIn = clamp01((p - 0.12) / 0.12);
  for (const f of field) {
    const x = cx + (f.x * w - cx) * spread;
    const y = cy + (f.y * h - cy) * spread;
    ctx.globalAlpha = fadeIn * (0.3 + f.b * 0.7);
    ctx.fillStyle = '#ece6d6';
    ctx.beginPath();
    ctx.arc(x, y, f.r, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.globalAlpha = 1;
}

function planetHue(temp) {
  if (temp < 0.55) return 220 - (temp / 0.55) * 90;
  return Math.max(10, 130 - ((temp - 0.55) / 0.65) * 115);
}

// Surface colors by temperature. Colors blend smoothly as a planet heats or cools.
const PLANET_STOPS = [
  [0.0, [170, 205, 225]],   // frozen: pale ice
  [0.3, [80, 125, 175]],    // cold: deep blue oceans
  [0.55, [70, 150, 125]],   // habitable: teal and blue-green
  [0.85, [176, 96, 64]],    // hot: rust and dry land
  [1.2, [224, 112, 58]]     // scorching: molten orange
];

function planetColor(temp) {
  if (temp <= PLANET_STOPS[0][0]) return PLANET_STOPS[0][1];
  for (let i = 1; i < PLANET_STOPS.length; i++) {
    const [t1, c1] = PLANET_STOPS[i];
    if (temp <= t1) {
      const [t0, c0] = PLANET_STOPS[i - 1];
      const k = (temp - t0) / (t1 - t0);
      return c0.map((v, j) => v + (c1[j] - v) * k);
    }
  }
  return PLANET_STOPS[PLANET_STOPS.length - 1][1];
}

function rgbaOf(c, shade = 1, a = 1) {
  const f = v => Math.min(255, Math.max(0, Math.round(v * shade)));
  return `rgba(${f(c[0])}, ${f(c[1])}, ${f(c[2])}, ${a})`;
}

// Deterministic value in [0, 1) for a planet's seed and index, so features stay put.
function seeded(seed, i) {
  const x = Math.sin(seed * 127.1 + i * 311.7) * 43758.5453;
  return x - Math.floor(x);
}

function drawPlanet(b, px, py, r) {
  const c = planetColor(b.temp);
  const orphan = b.orbit === null;
  const dim = orphan ? 0.6 : 1;

  // Scorch glow when the planet is far too hot
  const scorch = clamp01((b.temp - 1) / 0.2);
  if (scorch > 0) {
    const g = ctx.createRadialGradient(px, py, r, px, py, r * 2);
    g.addColorStop(0, `rgba(224, 112, 58, ${0.35 * scorch})`);
    g.addColorStop(1, 'rgba(224, 112, 58, 0)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(px, py, r * 2, 0, Math.PI * 2);
    ctx.fill();
  }

  // Lit body: brighter upper left, darker at the edge
  const grad = ctx.createRadialGradient(px - r * 0.35, py - r * 0.35, r * 0.1, px, py, r);
  grad.addColorStop(0, rgbaOf(c, 1.15 * dim));
  grad.addColorStop(0.7, rgbaOf(c, 0.9 * dim));
  grad.addColorStop(1, rgbaOf(c, 0.45 * dim));
  ctx.fillStyle = grad;
  ctx.beginPath();
  ctx.arc(px, py, r, 0, Math.PI * 2);
  ctx.fill();

  // Surface features are clipped to the planet's disc
  ctx.save();
  ctx.beginPath();
  ctx.arc(px, py, r, 0, Math.PI * 2);
  ctx.clip();

  // Ice caps grow as the planet cools
  const ice = clamp01((0.3 - b.temp) / 0.3);
  if (ice > 0) {
    ctx.fillStyle = `rgba(245, 248, 252, ${0.9 * ice})`;
    ctx.beginPath();
    ctx.ellipse(px, py - r * 0.95, r * 0.9, r * 0.4, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.beginPath();
    ctx.ellipse(px, py + r * 0.95, r * 0.9, r * 0.4, 0, 0, Math.PI * 2);
    ctx.fill();
  }

  // Life appears as green land, growing with local order
  const land = clamp01(b.order / 2);
  if (land > 0) {
    for (let i = 0; i < 5; i++) {
      const a = seeded(b.seed, i) * Math.PI * 2;
      const d = seeded(b.seed, i + 10) * r * 0.5;
      const s = r * (0.25 + seeded(b.seed, i + 20) * 0.25);
      ctx.fillStyle = `rgba(86, 166, 96, ${0.85 * land})`;
      ctx.beginPath();
      ctx.arc(px + Math.cos(a) * d, py + Math.sin(a) * d, s, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  // Clouds are strongest near the habitable band
  const cloud = clamp01(1 - Math.abs(b.temp - 0.55) / 0.4) * 0.5;
  if (cloud > 0) {
    for (let i = 0; i < 3; i++) {
      const cx = px + (seeded(b.seed, i + 30) - 0.5) * r * 1.4;
      const cy = py + (seeded(b.seed, i + 40) - 0.5) * r * 1.4;
      ctx.fillStyle = `rgba(236, 230, 214, ${0.25 * cloud})`;
      ctx.beginPath();
      ctx.ellipse(cx, cy, r * 0.45, r * 0.18, 0, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  ctx.restore();

  // Orphaned planets get a frost rim
  if (orphan) {
    ctx.strokeStyle = 'rgba(180, 210, 235, 0.35)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.arc(px, py, r, 0, Math.PI * 2);
    ctx.stroke();
  }
}

function hexagon(x, y, r) {
  ctx.beginPath();
  for (let i = 0; i < 6; i++) {
    const a = Math.PI / 3 * i;
    const px = x + Math.cos(a) * r;
    const py = y + Math.sin(a) * r;
    if (i === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
  }
  ctx.closePath();
}

function draw() {
  const w = innerWidth, h = innerHeight;
  if (bangDoneAt === null) {
    drawBang(w, h, (performance.now() - bangStart) / BANG_MS);
    return;
  }
  const intro = Math.min(1, (performance.now() - bangDoneAt) / 1200);
  ctx.fillStyle = VOID;
  ctx.fillRect(0, 0, w, h);

  // Starfield dims as entropy rises
  const fade = 1 - 0.6 * (t / MAX_T);
  for (const f of field) {
    ctx.globalAlpha = (0.3 + f.b * 0.7) * fade * intro;
    ctx.fillStyle = '#ece6d6';
    ctx.beginPath();
    ctx.arc(f.x * w, f.y * h, f.r, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.globalAlpha = 1;

  ctx.fillStyle = `rgba(40, 44, 70, ${0.18 * (t / MAX_T)})`;
  ctx.fillRect(0, 0, w, h);

  if (showOrbits) drawOrbits(w, h, intro);

  ctx.globalAlpha = intro;
  for (const b of bodies) {
    const px = b.x * w, py = b.y * h;

    if (b.type === 'star') {
      if (b.dead) {
        const age = REDUCED ? COLLAPSE_MS : Math.min(COLLAPSE_MS, performance.now() - b.collapseStart);
        const k = 1 - age / COLLAPSE_MS;
        if (k > 0) {
          const gr = 40 * k + 4;
          const g = ctx.createRadialGradient(px, py, 1, px, py, gr);
          g.addColorStop(0, `rgba(236, 230, 214, ${0.5 * k})`);
          g.addColorStop(1, 'rgba(236, 230, 214, 0)');
          ctx.fillStyle = g;
          ctx.beginPath();
          ctx.arc(px, py, gr, 0, Math.PI * 2);
          ctx.fill();

          ctx.fillStyle = `rgba(138, 132, 120, ${k})`;
          ctx.beginPath();
          ctx.arc(px, py, 2 + 6 * k, 0, Math.PI * 2);
          ctx.fill();

          ctx.strokeStyle = `rgba(236, 230, 214, ${0.5 * k})`;
          ctx.lineWidth = 1;
          ctx.beginPath();
          ctx.arc(px, py, 8 + (1 - k) * 36, 0, Math.PI * 2);
          ctx.stroke();
        }
        if (useSprites()) {
          drawDeadSunSprite(px, py);
        } else {
          ctx.strokeStyle = '#3b4262';
          ctx.lineWidth = 1.5;
          ctx.beginPath();
          ctx.arc(px, py, 8, 0, Math.PI * 2);
          ctx.stroke();
        }
        continue;
      }
      const glow = ctx.createRadialGradient(px, py, 2, px, py, 40 + b.lum * 60);
      const tint = useSprites() ? sunGlowRGB(b.lum) : '236, 230, 214';
      glow.addColorStop(0, `rgba(${tint}, ${0.45 * Math.min(1, b.lum)})`);
      glow.addColorStop(1, `rgba(${tint}, 0)`);
      ctx.fillStyle = glow;
      ctx.beginPath();
      ctx.arc(px, py, 40 + b.lum * 60, 0, Math.PI * 2);
      ctx.fill();
      if (useSprites()) {
        drawSunSprite(b, px, py);
      } else {
        ctx.fillStyle = b.lum > 0.3 ? '#ece6d6' : '#8a8478';
        ctx.beginPath();
        ctx.arc(px, py, 6 + b.lum * 6, 0, Math.PI * 2);
        ctx.fill();
      }
      if (b.boost > 0) {
        ctx.strokeStyle = 'rgba(224, 112, 58, 0.6)';
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.arc(px, py, 22, 0, Math.PI * 2);
        ctx.stroke();
      }
    }

    if (b.type === 'blackhole') {
      const appear = clamp01((performance.now() - b.born) / 1200);
      if (appear <= 0) continue;
      const rs = (5 + b.mass * 3) * appear;          // event horizon radius
      const glowR = (30 + b.lum * 50) * appear;
      const prevAlpha = ctx.globalAlpha;
      const glow = ctx.createRadialGradient(px, py, rs, px, py, glowR);
      glow.addColorStop(0, `rgba(224, 112, 58, ${Math.min(0.5, 0.3 * b.lum)})`);
      glow.addColorStop(1, 'rgba(224, 112, 58, 0)');
      ctx.fillStyle = glow;
      ctx.beginPath();
      ctx.arc(px, py, glowR, 0, Math.PI * 2);
      ctx.fill();

      if (useSprites()) {
        drawBlackHoleSprite(b, px, py, rs, appear);
      } else {
        // Accretion disk: a tilted ring, drawn behind and in front of the hole for depth.
        const ringA = 0.25 + Math.min(0.7, b.lum * 0.5);
        const tilt = -0.35 + Math.sin(b.spin * 0.15) * 0.05;
        const rx = rs * 2.8, ry = rs * 0.9;
        ctx.lineWidth = 2;
        ctx.strokeStyle = `rgba(224, 150, 80, ${ringA * 0.6})`;
        ctx.beginPath();
        ctx.ellipse(px, py, rx, ry, tilt, Math.PI, Math.PI * 2);
        ctx.stroke();
        ctx.fillStyle = VOID;
        ctx.beginPath();
        ctx.arc(px, py, rs, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = `rgba(236, 230, 214, ${0.55 * appear})`;
        ctx.lineWidth = 1;
        ctx.stroke();
        ctx.strokeStyle = `rgba(240, 170, 100, ${ringA})`;
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.ellipse(px, py, rx, ry, tilt, 0, Math.PI);
        ctx.stroke();
      }
      ctx.globalAlpha = prevAlpha;
    }

    if (b.type === 'planet') {
      const r = (useSprites() ? 9 : 6) + Math.min(b.order, 3) * (useSprites() ? 2 : 1.5);
      if (useSprites()) drawPlanetSprite(b, px, py, r); else drawPlanet(b, px, py, r);
      if (b.order > 0.2) {
        ctx.strokeStyle = `rgba(111, 191, 160, ${Math.min(1, b.order / 2)})`;
        ctx.lineWidth = 1.2;
        ctx.beginPath();
        ctx.arc(px, py, r + 5, 0, Math.PI * 2);
        ctx.stroke();
      }
      if (b.shielded) {
        ctx.strokeStyle = 'rgba(236, 230, 214, 0.5)';
        ctx.setLineDash([3, 4]);
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.arc(px, py, r + 10, 0, Math.PI * 2);
        ctx.stroke();
        ctx.setLineDash([]);
      }
    }

    if (b.type === 'structure') {
      const pulse = 1 + Math.sin(b.pulse * 3) * 0.06;
      const r = (6 + b.order * 2) * pulse;
      if (structureReady()) {
        drawStructureSprite(b, px, py, r);
      } else {
        hexagon(px, py, r);
        ctx.fillStyle = `rgba(111, 191, 160, ${0.18 + b.order * 0.2})`;
        ctx.fill();
        ctx.strokeStyle = '#6fbfa0';
        ctx.lineWidth = 1.2;
        ctx.stroke();
      }
    }
  }
  drawFx(w, h);
  ctx.globalAlpha = 1;
}