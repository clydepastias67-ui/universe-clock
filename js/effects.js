// Short animations for events and tool actions. Coordinates are normalized, like the bodies.
// Effects are skipped entirely when reduced motion is enabled.

const effects = [];

function addFx(dur, render) {
  if (REDUCED) return;
  effects.push({ start: performance.now(), dur, render });
}

function drawFx(w, h) {
  ctx.globalAlpha = 1;
  const now = performance.now();
  for (let i = effects.length - 1; i >= 0; i--) {
    const fx = effects[i];
    const ms = now - fx.start;
    if (ms >= fx.dur) { effects.splice(i, 1); continue; }
    fx.render(ms, w, h);
  }
}

// Expanding ring.
function ripple(x, y, rgb, dur, maxR, count = 1, gap = 350) {
  addFx(dur + (count - 1) * gap, (ms, w, h) => {
    for (let i = 0; i < count; i++) {
      const k = clamp01((ms - i * gap) / dur);
      if (k <= 0 || k >= 1) continue;
      ctx.strokeStyle = `rgba(${rgb}, ${0.7 * (1 - k)})`;
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.arc(x * w, y * h, maxR * easeOut(k), 0, Math.PI * 2);
      ctx.stroke();
    }
  });
}

// Scenario: a star is fed by a nebula. Gas spirals in and the star flares.
function nebulaFeed(s) {
  const dur = 2600;
  const pts = Array.from({ length: 26 }, () => ({ a: Math.random() * Math.PI * 2, r: rand(0.14, 0.28), d: Math.random() * 0.35 }));
  addFx(dur, (ms, w, h) => {
    const k = ms / dur;
    for (const p of pts) {
      const prog = clamp01((k - p.d) / (1 - p.d));
      if (prog <= 0) continue;
      const rr = p.r * (1 - easeOut(prog));
      const x = (s.x + Math.cos(p.a) * rr) * w;
      const y = (s.y + Math.sin(p.a) * rr) * h;
      ctx.fillStyle = `rgba(236, 230, 214, ${0.8 * (1 - prog * 0.6)})`;
      ctx.beginPath();
      ctx.arc(x, y, 1.6, 0, Math.PI * 2);
      ctx.fill();
    }
    if (k > 0.85) {
      const f = clamp01((k - 0.85) / 0.15);
      ctx.strokeStyle = `rgba(224, 112, 58, ${0.6 * (1 - f)})`;
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.arc(s.x * w, s.y * h, 8 + 30 * f, 0, Math.PI * 2);
      ctx.stroke();
    }
  });
}

// Scenario: a star burns down. Embers radiate outward as its energy spreads.
function burnDown(s) {
  const dur = 1800;
  const sparks = Array.from({ length: 18 }, (_, i) => ({ a: (i / 18) * Math.PI * 2 + rand(-0.1, 0.1), v: rand(0.08, 0.2) }));
  addFx(dur, (ms, w, h) => {
    const k = ms / dur;
    for (const sp of sparks) {
      const r = sp.v * easeOut(k);
      ctx.fillStyle = `rgba(224, 112, 58, ${0.8 * (1 - k)})`;
      ctx.beginPath();
      ctx.arc((s.x + Math.cos(sp.a) * r) * w, (s.y + Math.sin(sp.a) * r) * h, 1.8 * (1 - k * 0.5), 0, Math.PI * 2);
      ctx.fill();
    }
  });
}

// Scenario: a gas cloud collapses and ignites into a new star.
function condense(s) {
  const dur = 2400;
  const pts = Array.from({ length: 30 }, () => ({ a: Math.random() * Math.PI * 2, r: rand(0.1, 0.22), d: Math.random() * 0.3 }));
  addFx(dur, (ms, w, h) => {
    const k = ms / dur;
    for (const p of pts) {
      const prog = clamp01((k - p.d) / 0.6);
      if (prog <= 0 || prog >= 1) continue;
      const rr = p.r * (1 - easeOut(prog));
      ctx.fillStyle = `rgba(138, 132, 120, ${0.6 * (1 - prog * 0.5)})`;
      ctx.beginPath();
      ctx.arc((s.x + Math.cos(p.a) * rr) * w, (s.y + Math.sin(p.a) * rr) * h, 1.8, 0, Math.PI * 2);
      ctx.fill();
    }
    const ig = clamp01((k - 0.6) / 0.4);
    if (ig > 0) {
      const cx = s.x * w, cy = s.y * h, R = 30 + 40 * ig;
      const g = ctx.createRadialGradient(cx, cy, 1, cx, cy, R);
      g.addColorStop(0, `rgba(236, 230, 214, ${0.7 * Math.sin(ig * Math.PI)})`);
      g.addColorStop(1, 'rgba(236, 230, 214, 0)');
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(cx, cy, R, 0, Math.PI * 2);
      ctx.fill();
    }
  });
}

// Scenario: the cloud is scattered. Thin gas drifts outward and fades.
function scatterGas() {
  const dur = 2600;
  const pts = Array.from({ length: 32 }, () => ({ a: Math.random() * Math.PI * 2, d: rand(0.25, 0.45), o: Math.random() * 0.15 }));
  addFx(dur, (ms, w, h) => {
    const k = ms / dur;
    for (const p of pts) {
      const prog = clamp01((k - p.o) / (1 - p.o));
      if (prog <= 0) continue;
      const rr = 0.02 + p.d * easeOut(prog);
      ctx.fillStyle = `rgba(138, 132, 120, ${0.5 * (1 - prog)})`;
      ctx.beginPath();
      ctx.arc((0.5 + Math.cos(p.a) * rr) * w, (0.5 + Math.sin(p.a) * rr) * h, 2.4, 0, Math.PI * 2);
      ctx.fill();
    }
  });
}

// Scenario: two stars merge. Their glows converge, flash at the midpoint, and send a shockwave outward.
function mergeFx(ax, ay, bx, by, mx, my) {
  const dur = 2600;
  addFx(dur, (ms, w, h) => {
    if (ms < 1000) {
      const k = easeOut(clamp01(ms / 1000));
      for (const [sx, sy] of [[ax, ay], [bx, by]]) {
        const x = (sx + (mx - sx) * k) * w;
        const y = (sy + (my - sy) * k) * h;
        const R = 40 * (1 - k * 0.5) + 10;
        const g = ctx.createRadialGradient(x, y, 1, x, y, R);
        g.addColorStop(0, `rgba(236, 230, 214, ${0.5 * (1 - k * 0.3)})`);
        g.addColorStop(1, 'rgba(236, 230, 214, 0)');
        ctx.fillStyle = g;
        ctx.beginPath();
        ctx.arc(x, y, R, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    const f = clamp01((ms - 1000) / 500);
    if (f > 0 && f < 1) {
      const cx = mx * w, cy = my * h, R = 20 + 80 * f;
      const g = ctx.createRadialGradient(cx, cy, 1, cx, cy, R);
      g.addColorStop(0, `rgba(236, 230, 214, ${0.8 * Math.sin(f * Math.PI)})`);
      g.addColorStop(1, 'rgba(236, 230, 214, 0)');
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(cx, cy, R, 0, Math.PI * 2);
      ctx.fill();
    }

    const q = clamp01((ms - 1000) / 1600);
    if (q > 0 && q < 1) {
      ctx.strokeStyle = `rgba(224, 112, 58, ${0.7 * (1 - q)})`;
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.arc(mx * w, my * h, easeOut(q) * 140, 0, Math.PI * 2);
      ctx.stroke();
    }
  });
}

// Scenario: a cosmic ray storm. Streaks sweep diagonally across the sky.
function stormFx() {
  const dur = 2000;
  const streaks = Array.from({ length: 16 }, () => ({ x: Math.random(), y: rand(-0.2, 0.6), d: Math.random() * 0.5 }));
  addFx(dur, (ms, w, h) => {
    const k = ms / dur;
    ctx.lineWidth = 1;
    for (const s of streaks) {
      const prog = clamp01((k - s.d) / 0.5);
      if (prog <= 0 || prog >= 1) continue;
      const x1 = (s.x + 0.3 * prog) * w;
      const y1 = (s.y + 0.3 * prog) * h;
      ctx.strokeStyle = `rgba(236, 230, 214, ${0.35 * Math.sin(prog * Math.PI)})`;
      ctx.beginPath();
      ctx.moveTo(x1 - 60, y1 - 30);
      ctx.lineTo(x1, y1);
      ctx.stroke();
    }
  });
}
// Scenario: a black hole forms. A bright point shrinks to nothing and a ring spreads outward.
function bhFormFx(x, y, delay = 0) {
  addFx(delay + 1800, (ms, w, h) => {
    const m = ms - delay;
    if (m <= 0) return;
    const k = clamp01(m / 1800);
    const cx = x * w, cy = y * h;
    const R = 60 * (1 - easeOut(k)) + 4;
    const g = ctx.createRadialGradient(cx, cy, 1, cx, cy, R);
    g.addColorStop(0, `rgba(236, 230, 214, ${0.7 * (1 - k)})`);
    g.addColorStop(1, 'rgba(236, 230, 214, 0)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(cx, cy, R, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = `rgba(224, 112, 58, ${0.6 * (1 - k)})`;
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.arc(cx, cy, easeOut(k) * 120, 0, Math.PI * 2);
    ctx.stroke();
  });
}

// Scenario: a black hole evaporates. It brightens suddenly, flashes, and the light spreads out.
function evapFx(x, y) {
  addFx(2400, (ms, w, h) => {
    const cx = x * w, cy = y * h;
    const f = clamp01(ms / 500);
    if (f < 1) {
      const R = 16 + 60 * f;
      const g = ctx.createRadialGradient(cx, cy, 1, cx, cy, R);
      g.addColorStop(0, `rgba(255, 250, 235, ${0.95 * Math.sin(f * Math.PI)})`);
      g.addColorStop(1, 'rgba(255, 250, 235, 0)');
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(cx, cy, R, 0, Math.PI * 2);
      ctx.fill();
    }
    for (let i = 0; i < 3; i++) {
      const q = clamp01((ms - 300 - i * 300) / 1500);
      if (q <= 0 || q >= 1) continue;
      ctx.strokeStyle = `rgba(236, 230, 214, ${0.6 * (1 - q)})`;
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.arc(cx, cy, easeOut(q) * 160, 0, Math.PI * 2);
      ctx.stroke();
    }
  });
}