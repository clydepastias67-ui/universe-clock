// Game state and physics. Everything here runs in simulation time (eons), not real time.

let S, t, running, speed, tool, bodies, nextEvent, peakOrder, over, eventOpen, eventQueue;
let field = [];

function makeBody(type, x, y) {
  if (type === 'star') return { type, x, y, fuel: rand(60, 90), lum: 1, boost: 0, dead: false };
  if (type === 'planet') return { type, x, y, temp: 0.8, shielded: false, shieldT: 0, order: 0, seed: Math.random() * 1000 };
  return { type: 'structure', x, y, order: 1, pulse: Math.random() * 6 };
}

// Place a planet on its elliptical orbit around its host star.
function placePlanet(p) {
  const o = p.orbit;
  const d = o.r0 * (1 + o.ecc * Math.cos(o.angle));
  p.d = d;
  p.x = o.star.x + Math.cos(o.angle) * d;
  p.y = o.star.y + Math.sin(o.angle) * d;
}

// Nearest living star within maxD of point p, or null.
function nearestLivingStar(p, maxD) {
  let best = null, bestD = maxD;
  for (const s of bodies) {
    if (s.type !== 'star' || s.dead) continue;
    const d = dist(p, s);
    if (d < bestD) { bestD = d; best = s; }
  }
  return best;
}

// Attach a structure to the nearest living star, keeping its current offset so it moves with the star.
function attachStructure(b) {
  const h = nearestLivingStar(b, 0.3);
  b.host = h;
  if (h) {
    b.offX = b.x - h.x;
    b.offY = b.y - h.y;
  }
}

// Local order: the sum of structure and planet order.
function O() {
  let total = 0;
  for (const b of bodies) {
    if (b.type === 'structure') total += b.order;
    if (b.type === 'planet') total += b.order;
  }
  return total;
}

function starsAlive() {
  return bodies.filter(b => b.type === 'star' && !b.dead).length;
}

function init() {
  S = 0;
  t = 0;
  running = true;
  speed = 1;
  tool = 'inspect';
  bodies = [];
  peakOrder = 0;
  over = false;
  eventOpen = false;
  eventQueue = [];
  nextEvent = 6 + Math.random() * 4;

  for (let i = 0; i < 4; i++) bodies.push(makeBody('star', rand(0.15, 0.85), rand(0.2, 0.8)));

  const hosts = bodies.filter(b => b.type === 'star');
  for (let i = 0; i < 6; i++) {
    const r0 = rand(0.1, 0.32);
    const p = makeBody('planet', 0, 0);
    p.orbit = {
      star: hosts[i % hosts.length],
      r0,
      ecc: rand(0.1, 0.35),
      angle: rand(0, Math.PI * 2),
      omega: 0.08 / Math.pow(r0, 1.5)
    };
    placePlanet(p);
    bodies.push(p);
  }

  field = Array.from({ length: 200 }, () => ({ x: Math.random(), y: Math.random(), r: Math.random() * 1.3 + 0.2, b: Math.random() }));

  document.getElementById('log').innerHTML = '';
  document.getElementById('endOverlay').classList.remove('show');
  document.getElementById('eventOverlay').classList.remove('show');
  addLog('The universe begins. Its energy is concentrated and its entropy is low.');
  setHint('Choose a tool, then click the universe. Structures need a nearby star to survive.');
  document.getElementById('playBtn').textContent = 'Pause';
  updateButtons();
}

const STAR_PULL = 0.005;        // how fast nearby stars drift toward each other, per eon
const STAR_PULL_RANGE = 0.45;   // stars farther apart than this don't feel each other
const MERGE_DIST = 0.06;        // stars closer than this merge

// Nearby stars drift toward each other. Stars that get close enough merge.
function updateStarPairs(dt) {
  const alive = bodies.filter(b => b.type === 'star' && !b.dead);
  for (let i = 0; i < alive.length; i++) {
    for (let j = i + 1; j < alive.length; j++) {
      const a = alive[i], b = alive[j];
      const d = dist(a, b);
      if (d < MERGE_DIST) { mergeStars(a, b); return; }
      if (d < STAR_PULL_RANGE && d > 0) {
        const move = STAR_PULL * dt;
        const ux = (b.x - a.x) / d, uy = (b.y - a.y) / d;
        a.x += ux * move; a.y += uy * move;
        b.x -= ux * move; b.y -= uy * move;
      }
    }
  }
}

// Merge two stars into one. The brighter (more fuel) star survives at the midpoint.
function mergeStars(a, b) {
  const survivor = a.fuel >= b.fuel ? a : b;
  const absorbed = survivor === a ? b : a;
  const ax = a.x, ay = a.y, bx = b.x, by = b.y;
  const mx = (ax + bx) / 2, my = (ay + by) / 2;

  mergeFx(ax, ay, bx, by, mx, my);

  survivor.x = mx;
  survivor.y = my;
  survivor.fuel = Math.min(140, survivor.fuel + absorbed.fuel * 0.6);
  survivor.lum = 1;

  // Planets of the absorbed star now orbit the survivor
  for (const p of bodies) {
    if (p.type === 'planet' && p.orbit && p.orbit.star === absorbed) p.orbit.star = survivor;
  }
  for (const sb of bodies) {
    if (sb.type === 'structure' && sb.host === absorbed) {
      sb.host = survivor;
      sb.offX = sb.x - survivor.x;
      sb.offY = sb.y - survivor.y;
    }
  }
  bodies = bodies.filter(x => x !== absorbed);

  S += 3;
  addLog('Two stars collide and merge into one brighter star. Their combined energy spreads outward.');
}

// One simulation step of dt eons.
function step(dt) {
  t = Math.min(MAX_T, t + dt);
  const T = 1 / (1 + 0.04 * t);
  let radiation = 0;

  const stars = bodies.filter(b => b.type === 'star' && !b.dead);
  for (const s of stars) {
    const burn = (0.6 + (s.boost > 0 ? 1.5 : 0)) * dt;
    s.fuel -= burn;
    if (s.boost > 0) s.boost = Math.max(0, s.boost - dt);
    s.lum = Math.max(0.2, Math.min(1, s.fuel / 60)) * (s.boost > 0 ? 1.8 : 1);
    radiation += s.lum * 0.4 * dt;
    if (s.fuel <= 0) {
      s.dead = true;
      s.lum = 0;
      s.collapseStart = performance.now();
      addLog('A star has burned out and gone dark. Its energy is now spread across the universe.');
    }
  }

  updateStarPairs(dt);

  for (const p of bodies.filter(b => b.type === 'planet')) {
    let warm = 0;
    const o = p.orbit;
    if (o) {
      if (o.star.dead) {
        p.orbit = null;
        addLog('A planet has lost its star and is drifting alone, slowly cooling.');
      } else {
        o.angle += o.omega * dt;
        placePlanet(p);
        warm = o.star.lum * 0.9 / (0.3 + p.d * p.d * 8);
      }
    }

    const target = T * 0.6 + warm;
    const rate = (p.shielded ? 0.1 : 0.35) * dt;
    p.temp += (target - p.temp) * Math.min(1, rate);

    if (p.shieldT > 0) {
      p.shieldT -= dt;
      if (p.shieldT <= 0) p.shielded = false;
    }

    if (p.temp > 0.35 && p.temp < 0.75) p.order = Math.min(3, p.order + 0.05 * dt);
    else p.order = Math.max(0, p.order - 0.03 * dt);

    radiation += p.order * 0.05 * dt;
  }

  for (const b of bodies.filter(b => b.type === 'structure')) {
    if (!b.host || b.host.dead) attachStructure(b);
    if (b.host) {
      b.x = b.host.x + b.offX;
      b.y = b.host.y + b.offY;
    }
    const near = !!b.host && !b.host.dead && b.host.lum > 0.2;
    b.order += (near ? 0.02 : -0.12) * dt;
    b.order = Math.min(2, b.order);
    b.pulse += dt;
    radiation += b.order * 0.3 * dt;
  }

  const before = bodies.length;
  bodies = bodies.filter(b => !(b.type === 'structure' && b.order <= 0));
  if (bodies.length < before) addLog('A structure collapsed. Without energy flowing through it, its order dissolved.');

  S += dt * (0.5 + radiation);
  peakOrder = Math.max(peakOrder, O());
}