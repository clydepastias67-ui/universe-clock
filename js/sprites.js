// Custom SVG art for suns, black holes and planets. Files live in assets/.
// Each SVG is baked once into a canvas, then drawn every frame. If any file fails to load,
// spritesReady() stays false and render.js falls back to the original vector drawing.

const SPRITE_NAMES = [
  'sun-bright', 'sun-warm', 'sun-dim', 'sun-ember', 'sun-dead',
  'bh-bright', 'bh-dim', 'bh-evaporating',
  'planet-frozen', 'planet-cold', 'planet-temperate', 'planet-hot', 'planet-scorched',
  'planet-life', 'planet-thriving', 'planet-clouds', 'planet-shade'
];
const SPRITE_PX = 256;          // baked resolution; the SVGs are 128 units wide
const sprites = {};
let spritesLoaded = 0;

function loadSprites() {
  for (const name of SPRITE_NAMES) {
    const img = new Image();
    img.onload = () => {
      const c = document.createElement('canvas');
      c.width = c.height = SPRITE_PX;
      c.getContext('2d').drawImage(img, 0, 0, SPRITE_PX, SPRITE_PX);
      sprites[name] = c;
      spritesLoaded++;
    };
    img.src = 'assets/' + name + '.svg';
  }
}

function spritesReady() { return spritesLoaded === SPRITE_NAMES.length; }

// Draw a sprite centred on (x, y). "size" is the width of the whole 128-unit image in pixels.
function drawSprite(name, x, y, size, alpha = 1) {
  if (alpha <= 0.003) return;
  const prev = ctx.globalAlpha;
  ctx.globalAlpha = prev * alpha;
  ctx.drawImage(sprites[name], x - size / 2, y - size / 2, size, size);
  ctx.globalAlpha = prev;
}

// Pick the two neighbouring stages for a value, so stages crossfade instead of popping.
// "stops" is [[value, name], ...] sorted by value ascending. Returns [lowerName, upperName, k].
function stagePair(stops, v) {
  if (v <= stops[0][0]) return [stops[0][1], stops[0][1], 0];
  for (let i = 1; i < stops.length; i++) {
    if (v <= stops[i][0]) {
      const [v0, n0] = stops[i - 1], [v1, n1] = stops[i];
      return [n0, n1, (v - v0) / (v1 - v0)];
    }
  }
  const last = stops[stops.length - 1][1];
  return [last, last, 0];
}

// ---- Suns: stages by brightness ----
const SUN_STOPS = [[0.2, 'sun-ember'], [0.4, 'sun-dim'], [0.65, 'sun-warm'], [1.0, 'sun-bright']];
const SUN_GLOW = { 'sun-ember': [170, 70, 40], 'sun-dim': [232, 128, 70], 'sun-warm': [255, 206, 130], 'sun-bright': [255, 240, 200] };

function sunGlowRGB(lum) {
  const [a, b, k] = stagePair(SUN_STOPS, lum);
  const ca = SUN_GLOW[a], cb = SUN_GLOW[b];
  return ca.map((v, i) => Math.round(v + (cb[i] - v) * k)).join(', ');
}

function drawSunSprite(b, px, py, scale = 1) {
  const bodyR = (6 + Math.min(1, b.lum) * 6) * scale;
  const size = bodyR / 22 * 128;
  const [lo, hi, k] = stagePair(SUN_STOPS, b.lum);
  drawSprite(lo, px, py, size, 1);
  if (hi !== lo) drawSprite(hi, px, py, size, k);
}

function drawDeadSunSprite(px, py, scale = 1) {
  drawSprite('sun-dead', px, py, 9 / 22 * 128 * scale);
}

// ---- Black holes: bright disk -> dim disk -> evaporating ----
function drawBlackHoleSprite(b, px, py, rs, appear) {
  const size = rs / 14 * 128;
  const wBright = clamp01((b.disk - 0.15) / 0.55);
  const evap = clamp01((1.0 - b.mass) / 0.6);
  const wobble = Math.sin(b.spin * 0.15) * 0.05;
  ctx.save();
  ctx.translate(px, py);
  ctx.rotate(wobble);
  drawSprite('bh-dim', 0, 0, size, (1 - evap));
  drawSprite('bh-bright', 0, 0, size, wBright * (1 - evap));
  drawSprite('bh-evaporating', 0, 0, size * (1 + 0.04 * Math.sin(b.spin * 3)), evap);
  ctx.restore();
}

// ---- Planets: base by temperature, overlays for life, cities and clouds ----
const PLANET_STAGE_STOPS = [[0.0, 'planet-frozen'], [0.3, 'planet-cold'], [0.55, 'planet-temperate'], [0.85, 'planet-hot'], [1.2, 'planet-scorched']];

function drawPlanetSprite(b, px, py, r) {
  const size = r * 2 * (64 / 48);
  const orphan = b.orbit === null;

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

  ctx.save();
  ctx.translate(px, py);

  // Surface turns with the planet's seed, so every planet looks a little different.
  ctx.rotate(b.seed * 6.2832);
  const [lo, hi, k] = stagePair(PLANET_STAGE_STOPS, b.temp);
  drawSprite(lo, 0, 0, size, 1);
  if (hi !== lo) drawSprite(hi, 0, 0, size, k);
  drawSprite('planet-life', 0, 0, size, clamp01(b.order / 2) * 0.95);
  drawSprite('planet-thriving', 0, 0, size, clamp01((b.order - 1.5) / 1.5));
  ctx.rotate(b.seed * 4.1);
  const cloud = clamp01(1 - Math.abs(b.temp - 0.55) / 0.4);
  drawSprite('planet-clouds', 0, 0, size, cloud * 0.9);

  // Lighting and atmosphere stay fixed, so the sun side is always the upper left.
  ctx.rotate(-b.seed * 6.2832 - b.seed * 4.1);
  drawSprite('planet-shade', 0, 0, size, 1);

  if (orphan) {
    ctx.fillStyle = 'rgba(10, 12, 22, 0.35)';
    ctx.beginPath();
    ctx.arc(0, 0, r, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = 'rgba(180, 210, 235, 0.35)';
    ctx.lineWidth = 1;
    ctx.stroke();
  }
  ctx.restore();
}

// The structure loads on its own, so it shows even if the other sprite files are missing.
function loadStructureSprite() {
  const img = new Image();
  img.onload = () => {
    const c = document.createElement('canvas');
    c.width = c.height = SPRITE_PX;
    c.getContext('2d').drawImage(img, 0, 0, SPRITE_PX, SPRITE_PX);
    sprites['structure'] = c;
  };
  img.src = 'assets/structure.svg';
}

function structureReady() { return !!sprites['structure']; }

// The SVG's outer frame spans 112 of its 128 units, so the sprite is sized to match the old hexagon radius r.
// The frame rotates slowly with the simulation clock and brightens with order.
function drawStructureSprite(b, px, py, r) {
  const size = r * 2 * (128 / 112);
  const alpha = clamp01(0.5 + b.order * 0.25);
  ctx.save();
  ctx.translate(px, py);
  ctx.rotate(b.pulse * 0.15);
  drawSprite('structure', 0, 0, size, alpha);
  ctx.restore();
}

loadSprites();
loadStructureSprite();