// Game state and physics. Everything here runs in simulation time (eons), not real time.

let S, t, running, speed, tool, bodies, nextEvent, peakOrder, over, eventOpen, eventQueue;
let orderEons, lastEvapT;   // order integrated over time, and when the last black hole evaporated
let field = [];

function makeBody(type, x, y) {
  if (type === 'star') { const f = rand(60, 90); return { type, x, y, fuel: f, maxFuel: f, lum: 1, boost: 0, dead: false }; }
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
    if ((s.type !== 'star' && s.type !== 'blackhole') || s.dead) continue;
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
  if (typeof closeInspect === 'function') closeInspect();
  peakOrder = 0;
  orderEons = 0;
  lastEvapT = null;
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


// ---- Rogue planets ----
const STAR_CAPTURE_RANGE = 0.12;  // free-floating planets this close fall into orbit around a star
const ROGUE_PULL = 0.004;         // free-floating planets drift toward stars within STAR_PULL_RANGE, per eon

// Free-floating planets drift toward nearby stars and fall into orbit when close enough.
// Black holes capture their own planets in updateBlackHoles().
function captureRoguePlanets(dt) {
  for (const p of bodies.filter(b => b.type === 'planet' && !b.orbit)) {
    let best = null, bestD = STAR_PULL_RANGE;
    for (const s of bodies) {
      if (s.type !== 'star' || s.dead) continue;
      const d = dist(p, s);
      if (d < bestD) { bestD = d; best = s; }
    }
    if (!best) continue;
    if (bestD < STAR_CAPTURE_RANGE) {
      const ecc = 0.15;
      const angle = Math.atan2(p.y - best.y, p.x - best.x);
      const r0 = Math.max(0.09, bestD / (1 + ecc * Math.cos(angle)));
      p.orbit = { star: best, r0, ecc, angle, omega: 0.08 / Math.pow(r0, 1.5) };
      ripple(p.x, p.y, '111, 191, 160', 1000, 34);
      addLog('A drifting planet is captured by a star and begins to orbit it.');
    } else {
      const move = ROGUE_PULL * dt;
      p.x += (best.x - p.x) / bestD * move;
      p.y += (best.y - p.y) / bestD * move;
    }
  }
}

// ---- Black holes ----
const STAR_BURN = 0.9;          // fuel a star burns per eon
const BH_STAR_FUEL = 75;        // a star that started with at least this much fuel collapses into a black hole when it dies
const COLLAPSE_FUEL = 90;       // two merging stars with at least this much combined fuel collapse straight into a black hole
const FUEL_TO_MASS = 1 / 45;    // black hole mass from the fuel of the star(s) that made it
const BH_RANGE = 0.3;           // stars this close feel the black hole's pull
const BH_PULL = 0.006;          // drift speed toward a black hole, per unit mass, per eon
const SWALLOW_DIST = 0.04;      // anything this close is swallowed
const CAPTURE_RANGE = 0.25;     // free-floating planets this close fall into orbit around it
const DISK_FADE = 0.04;         // the accretion disk dims by this much per eon unless fed
const HAWK_K = 0.09;            // Hawking evaporation: mass lost per eon is HAWK_K / mass^2, so small holes evaporate faster
const EVAP_MASS = 0.25;         // below this mass the hole vanishes in a final burst

function makeBlackHole(x, y, fuel, delayMs = 0) {
  return { type: 'blackhole', x, y, mass: fuel * FUEL_TO_MASS, disk: 0.9, lum: 0.9, dead: false,
           spin: Math.random() * 6, born: performance.now() + delayMs };
}

// Brightness of a black hole: its accretion disk, plus a small Hawking glow that grows as it shrinks.
function bhLum(bh) {
  return Math.min(1.8, bh.disk + Math.min(1.2, 0.2 / bh.mass));
}

// A dying massive star leaves a black hole in the same spot. Its planets and structures stay with it.
function starToBlackHole(s) {
  const bh = makeBlackHole(s.x, s.y, s.maxFuel);
  for (const p of bodies) {
    if (p.type === 'planet' && p.orbit && p.orbit.star === s) p.orbit.star = bh;
    if (p.type === 'structure' && p.host === s) p.host = bh;
  }
  bodies = bodies.filter(x => x !== s);
  bodies.push(bh);
  S += 3;
  bhFormFx(bh.x, bh.y);
  addLog('A massive star collapses into a black hole. Matter falling into it glows for a while, and then the glow fades.');
}

// Two heavy stars merge into a black hole instead of a brighter star.
function mergeIntoBlackHole(a, b, mx, my, fuel) {
  const bh = makeBlackHole(mx, my, fuel, 1000);
  for (const p of bodies) {
    if (p.type === 'planet' && p.orbit && (p.orbit.star === a || p.orbit.star === b)) p.orbit.star = bh;
    if (p.type === 'structure' && (p.host === a || p.host === b)) {
      p.host = bh;
      p.offX = p.x - mx;
      p.offY = p.y - my;
    }
  }
  bodies = bodies.filter(x => x !== a && x !== b);
  bodies.push(bh);
  S += 6;
  bhFormFx(mx, my, 1000);
  addLog('Two massive stars collide and collapse into a black hole. Nothing escapes it, but the matter falling in glows brightly.');
}

function swallowStar(bh, s) {
  bh.mass += s.fuel / 120;
  bh.disk = Math.min(2, bh.disk + 0.4 + s.lum * 0.5);
  S += 2 + bh.mass;
  for (const p of bodies) {
    if (p.type === 'planet' && p.orbit && p.orbit.star === s) p.orbit = null;
    if (p.type === 'structure' && p.host === s) p.host = null;
  }
  bodies = bodies.filter(x => x !== s);
  ripple(bh.x, bh.y, '224, 112, 58', 1400, 70, 2, 250);
  addLog('A black hole tears apart a star that drifted too close. The star is gone, and its fuel flares in the disk.');
}

function evaporate(bh) {
  bh.dead = true;
  lastEvapT = t;
  S += 4;
  for (const p of bodies) {
    if (p.type === 'planet' && p.orbit && p.orbit.star === bh) p.orbit = null;
  }
  bodies = bodies.filter(x => x !== bh);
  evapFx(bh.x, bh.y);
  addLog('A black hole has evaporated. Hawking radiation took its mass, and it ended in a last flash of light.');
}

// Gravity, accretion, and Hawking evaporation. Returns the radiation these holes add to entropy.
function updateBlackHoles(dt) {
  let radiation = 0;
  for (const bh of bodies.filter(b => b.type === 'blackhole' && !b.dead)) {
    bh.disk = Math.max(0, bh.disk - DISK_FADE * dt);
    bh.spin += dt * 0.6;

    for (const s of bodies.filter(b => b.type === 'star' && !b.dead)) {
      const d = dist(s, bh);
      if (d < SWALLOW_DIST) { swallowStar(bh, s); continue; }
      if (d < BH_RANGE) {
        const move = BH_PULL * bh.mass * 2 * (1 - d / BH_RANGE) * dt;
        s.x += (bh.x - s.x) / d * move;
        s.y += (bh.y - s.y) / d * move;
      }
    }

    for (const b of bodies.filter(x => x.type === 'structure')) {
      if (dist(b, bh) < SWALLOW_DIST) {
        bodies = bodies.filter(x => x !== b);
        bh.mass += 0.05;
        bh.disk = Math.min(2, bh.disk + 0.15);
        S += 0.5;
        addLog('A structure drifted into a black hole and was swallowed.');
      }
    }

    // Free-floating planets fall into orbit around the nearest black hole.
    for (const p of bodies.filter(b => b.type === 'planet' && !b.orbit)) {
      const d = dist(p, bh);
      if (d < CAPTURE_RANGE) {
        const ecc = 0.15;
        const angle = Math.atan2(p.y - bh.y, p.x - bh.x);
        const r0 = Math.max(0.09, d / (1 + ecc * Math.cos(angle)));
        p.orbit = { star: bh, r0, ecc, angle, omega: 0.08 / Math.pow(r0, 1.5) };
        addLog('A drifting planet is captured by a black hole and begins to orbit it.');
      }
    }

    const loss = HAWK_K / (bh.mass * bh.mass) * dt;
    bh.mass -= loss;
    S += loss * 3;
    bh.lum = bhLum(bh);
    radiation += bh.lum * 0.4 * dt;
    if (bh.mass <= EVAP_MASS) evaporate(bh);
  }
  return radiation;
}

function blackHolesAlive() {
  return bodies.filter(b => b.type === 'blackhole' && !b.dead).length;
}

// Efficiency: how much order the universe held per unit of entropy it paid. Higher is better.
function efficiency() {
  return orderEons / Math.max(S, 1);
}

function ratingFor(e) {
  if (e >= 5) return 'Brilliant';
  if (e >= 3.5) return 'Steady';
  if (e >= 2) return 'Flickering';
  return 'Faint';
}

const STAR_PULL = 0.005;        // base drift speed of stars toward each other, per eon
const STAR_PULL_RANGE = 0.2;    // only stars this close feel each other; the pull gets stronger as they get closer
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
        const move = STAR_PULL * 2 * (1 - d / STAR_PULL_RANGE) * dt;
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

  const mergedFuel = Math.min(140, survivor.fuel + absorbed.fuel * 0.6);
  if (mergedFuel >= COLLAPSE_FUEL) { mergeIntoBlackHole(a, b, mx, my, mergedFuel); return; }

  survivor.x = mx;
  survivor.y = my;
  survivor.fuel = mergedFuel;
  survivor.maxFuel = Math.max(survivor.maxFuel, mergedFuel);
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
    const burn = (STAR_BURN + (s.boost > 0 ? 1.5 : 0)) * dt;
    s.fuel -= burn;
    s.maxFuel = Math.max(s.maxFuel, s.fuel);
    if (s.boost > 0) s.boost = Math.max(0, s.boost - dt);
    s.lum = Math.max(0.2, Math.min(1, s.fuel / 60)) * (s.boost > 0 ? 1.8 : 1);
    radiation += s.lum * 0.4 * dt;
    if (s.fuel <= 0 && s.maxFuel >= BH_STAR_FUEL) {
      starToBlackHole(s);
    } else if (s.fuel <= 0) {
      s.dead = true;
      s.lum = 0;
      s.collapseStart = performance.now();
      addLog('A star has burned out and gone dark. Its energy is now spread across the universe.');
    }
  }

  updateStarPairs(dt);
  radiation += updateBlackHoles(dt);
  captureRoguePlanets(dt);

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
  orderEons += O() * dt;
}