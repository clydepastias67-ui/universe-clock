// Inspect panel: a small live close-up of the selected body, with its stats.
// Reuses the same drawing code as the main view by pointing the global ctx at the panel's canvas.

let inspected = null;
let inspectHtml = '';
const IN_PX = 150;
const inspectPanel = document.getElementById('inspectPanel');
const inspectCanvas = document.getElementById('inspectCanvas');
const inspectCtx = inspectCanvas.getContext('2d');

(function sizeInspectCanvas() {
  const dpr = window.devicePixelRatio || 1;
  inspectCanvas.width = IN_PX * dpr;
  inspectCanvas.height = IN_PX * dpr;
  inspectCtx.setTransform(dpr, 0, 0, dpr, 0, 0);
})();

function inspectBody(b) {
  inspected = b;
  inspectHtml = '';
  inspectPanel.classList.add('show');
}

function closeInspect() {
  inspected = null;
  inspectPanel.classList.remove('show');
}

function stateLabel(p) {
  if (p.temp < 0.15) return 'Frozen';
  if (p.temp < 0.4) return 'Cold';
  if (p.temp < 0.7) return p.order > 2 ? 'Thriving world' : p.order > 0.3 ? 'Living world' : 'Temperate';
  if (p.temp < 1.0) return 'Hot';
  return 'Scorched';
}

function inspectInfo(b) {
  const row = (k, v) => `<div class="irow"><span>${k}</span><span>${v}</span></div>`;
  if (b.type === 'planet') {
    const host = !b.orbit ? 'None (rogue)' : b.orbit.star.type === 'blackhole' ? 'Black hole' : 'Star';
    return { name: 'Planet', sub: stateLabel(b),
      rows: row('Temperature', b.temp.toFixed(2)) + row('Order', b.order.toFixed(2)) + row('Orbits', host) + row('Shielded', b.shielded ? 'Yes' : 'No') };
  }
  if (b.type === 'star') {
    const n = bodies.filter(p => p.type === 'planet' && p.orbit && p.orbit.star === b).length;
    if (b.dead) return { name: 'Dead star', sub: 'Out of fuel', rows: row('Planets left', n) };
    return { name: 'Star', sub: b.boost > 0 ? 'Boosted' : 'Burning',
      rows: row('Fuel', b.fuel.toFixed(0)) + row('Brightness', b.lum.toFixed(2)) + row('Planets', n) };
  }
  if (b.type === 'blackhole') {
    const n = bodies.filter(p => p.type === 'planet' && p.orbit && p.orbit.star === b).length;
    return { name: 'Black hole', sub: b.mass < 1 ? 'Evaporating' : 'Shrinking slowly',
      rows: row('Mass', b.mass.toFixed(2)) + row('Disk glow', b.lum.toFixed(2)) + row('Planets', n) };
  }
  const powered = !b.host || b.host.dead ? 'Nothing' : b.host.type === 'blackhole' ? 'Black hole' : 'Star';
  return { name: 'Structure', sub: b.order > 1.5 ? 'Flourishing' : 'Growing',
    rows: row('Order', b.order.toFixed(2)) + row('Powered by', powered) };
}

function drawInspectCanvas(b) {
  const main = ctx;
  ctx = inspectCtx;
  try {
    const S = IN_PX, cx = S / 2, cy = S / 2;
    ctx.globalAlpha = 1;
    ctx.fillStyle = VOID;
    ctx.fillRect(0, 0, S, S);
    for (let i = 0; i < 26; i++) {
      ctx.globalAlpha = 0.2 + seeded(9, i + 50) * 0.5;
      ctx.fillStyle = '#ece6d6';
      ctx.beginPath();
      ctx.arc(seeded(9, i) * S, seeded(9, i + 25) * S, 0.5 + seeded(9, i + 75) * 0.8, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;

    if (b.type === 'planet') {
      const r = 42;
      if (useSprites()) drawPlanetSprite(b, cx, cy, r); else drawPlanet(b, cx, cy, r);
      if (b.order > 0.2) {
        ctx.strokeStyle = `rgba(111, 191, 160, ${Math.min(1, b.order / 2)})`;
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.arc(cx, cy, r + 6, 0, Math.PI * 2);
        ctx.stroke();
      }
      if (b.shielded) {
        ctx.strokeStyle = 'rgba(236, 230, 214, 0.5)';
        ctx.setLineDash([3, 4]);
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.arc(cx, cy, r + 12, 0, Math.PI * 2);
        ctx.stroke();
        ctx.setLineDash([]);
      }
    } else if (b.type === 'star') {
      if (b.dead) {
        if (useSprites()) drawDeadSunSprite(cx, cy, 5);
        else { ctx.strokeStyle = '#3b4262'; ctx.lineWidth = 2; ctx.beginPath(); ctx.arc(cx, cy, 22, 0, Math.PI * 2); ctx.stroke(); }
      } else {
        const tint = useSprites() ? sunGlowRGB(b.lum) : '236, 230, 214';
        const g = ctx.createRadialGradient(cx, cy, 4, cx, cy, 72);
        g.addColorStop(0, `rgba(${tint}, ${0.5 * Math.min(1, b.lum)})`);
        g.addColorStop(1, `rgba(${tint}, 0)`);
        ctx.fillStyle = g;
        ctx.beginPath();
        ctx.arc(cx, cy, 72, 0, Math.PI * 2);
        ctx.fill();
        if (useSprites()) drawSunSprite(b, cx, cy, 26 / (6 + Math.min(1, b.lum) * 6));
        else { ctx.fillStyle = '#ece6d6'; ctx.beginPath(); ctx.arc(cx, cy, 22, 0, Math.PI * 2); ctx.fill(); }
      }
    } else if (b.type === 'blackhole') {
      const g = ctx.createRadialGradient(cx, cy, 10, cx, cy, 72);
      g.addColorStop(0, `rgba(224, 112, 58, ${Math.min(0.5, 0.3 * b.lum)})`);
      g.addColorStop(1, 'rgba(224, 112, 58, 0)');
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(cx, cy, 72, 0, Math.PI * 2);
      ctx.fill();
      if (useSprites()) drawBlackHoleSprite(b, cx, cy, 16, 1);
      else { ctx.fillStyle = VOID; ctx.beginPath(); ctx.arc(cx, cy, 18, 0, Math.PI * 2); ctx.fill(); ctx.strokeStyle = 'rgba(236,230,214,.55)'; ctx.lineWidth = 1; ctx.stroke(); }
    } else {
      const pulse = 1 + Math.sin(b.pulse * 3) * 0.06;
      const r = (22 + b.order * 6) * pulse;
      if (structureReady()) {
        drawStructureSprite(b, cx, cy, r);
      } else {
        hexagon(cx, cy, r);
        ctx.fillStyle = `rgba(111, 191, 160, ${0.18 + b.order * 0.2})`;
        ctx.fill();
        ctx.strokeStyle = '#6fbfa0';
        ctx.lineWidth = 1.6;
        ctx.stroke();
      }
    }
  } finally {
    ctx = main;
  }
}

// Called every frame. Closes itself if the body is gone.
function updateInspect() {
  if (!inspected) return;
  if (!bodies.includes(inspected)) { closeInspect(); return; }
  drawInspectCanvas(inspected);
  const info = inspectInfo(inspected);
  const html = `<div class="iname">${info.name}</div><div class="isub">${info.sub}</div>${info.rows}`;
  if (html !== inspectHtml) {
    inspectHtml = html;
    document.getElementById('inspectInfo').innerHTML = html;
  }
}

document.getElementById('inspectClose').onclick = closeInspect;
window.addEventListener('keydown', e => { if (e.key === 'Escape') closeInspect(); });