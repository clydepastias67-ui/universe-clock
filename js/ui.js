// DOM updates and player input: log, hint, HUD, controls, end screen, and clicks on the universe.

function addLog(msg) {
  const log = document.getElementById('log');
  const div = document.createElement('div');
  div.className = 'logline';
  div.textContent = msg;
  log.prepend(div);
  while (log.children.length > 4) log.removeChild(log.lastChild);
}

function setHint(msg) {
  document.getElementById('hint').textContent = msg;
}

function updateHUD() {
  const T = 1 / (1 + 0.04 * t);
  const o = O();
  document.getElementById('eon').textContent = t.toFixed(1);
  document.getElementById('temp').textContent = T.toFixed(2);
  document.getElementById('entropy').textContent = S.toFixed(1);
  document.getElementById('entropyBar').style.width = Math.min(100, S / 1.5) + '%';
  document.getElementById('order').textContent = o.toFixed(1);
  document.getElementById('orderBar').style.width = Math.min(100, o / 6 * 100) + '%';
  document.getElementById('stars').textContent = starsAlive();
  document.getElementById('holes').textContent = blackHolesAlive();
  document.getElementById('eff').textContent = efficiency().toFixed(2);
  document.getElementById('progressFill').style.width = (t / MAX_T * 100) + '%';
}

function updateButtons() {
  document.querySelectorAll('.speed').forEach(b => b.classList.toggle('on', Number(b.dataset.speed) === speed));
  document.querySelectorAll('.tool').forEach(b => b.classList.toggle('on', b.dataset.tool === tool));
}

function endGame() {
  over = true;
  const structures = bodies.filter(b => b.type === 'structure').length;
  const lifePlanets = bodies.filter(b => b.type === 'planet' && b.order > 0.5).length;
  const eff = efficiency();
  const rating = ratingFor(eff);
  const holes = blackHolesAlive();

  let verdict;
  if (rating === 'Brilliant') verdict = 'You kept a lot of order alive for very little entropy. The universe still won in the end, but you made it work for it.';
  else if (rating === 'Steady') verdict = 'You built pockets of order that held on for a long time. Each one cost the universe more entropy than it saved, which is exactly how the second law works.';
  else if (rating === 'Flickering') verdict = 'You kept some order alive for a while, but much of it was bought with expensive actions, and the universe won in the end.';
  else verdict = 'Almost nothing you did lasted. Without energy flowing through a system, order falls apart, and the universe slid toward uniform heat.';

  let epilogue = '';
  if (holes > 0) {
    epilogue = `${holes === 1 ? 'A black hole is' : holes + ' black holes are'} still here, shrinking by Hawking radiation. They will outlast every star, but not forever. Eventually each one will shrink to nothing and vanish in a last flash.`;
  } else if (lastEvapT !== null) {
    epilogue = `The last black hole evaporated at eon ${lastEvapT.toFixed(1)}. After that flash, only thin, cold radiation was left.`;
  }

  document.getElementById('endText').innerHTML =
    `Total entropy reached <strong>${S.toFixed(1)}</strong>.<br>` +
    `Order held across time: <strong>${orderEons.toFixed(0)}</strong> order-eons. Peak local order: <strong>${peakOrder.toFixed(1)}</strong>.<br>` +
    `Efficiency: <strong>${eff.toFixed(2)}</strong> order per entropy (<strong>${rating}</strong>).<br>` +
    `Structures still standing: <strong>${structures}</strong>. Living planets: <strong>${lifePlanets}</strong>.<br><br>` +
    verdict + (epilogue ? '<br><br>' + epilogue : '');
  document.getElementById('endOverlay').classList.add('show');
}

// Clicks on the universe apply the selected tool.
canvas.addEventListener('click', e => {
  if (eventOpen || over) return;
  const nx = e.clientX / innerWidth;
  const ny = e.clientY / innerHeight;
  const click = { x: nx, y: ny };

  let nearest = null, best = 0.06;
  for (const b of bodies) {
    const d = dist(click, b);
    if (d < best) { best = d; nearest = b; }
  }

  if (tool === 'inspect') {
    if (!nearest) { closeInspect(); return setHint('Empty space. Nothing is here.'); }
    inspectBody(nearest);
    if (nearest.type === 'star') setHint(nearest.dead ? 'A dead star. Its fuel is gone.' : `A star with ${nearest.fuel.toFixed(0)} fuel left. ${nearest.boost > 0 ? 'It is currently boosted.' : ''}`);
    if (nearest.type === 'planet') setHint(`A planet at temperature ${nearest.temp.toFixed(2)}. ${nearest.shielded ? 'It is shielded.' : ''} ${nearest.temp > 0.35 && nearest.temp < 0.75 ? 'It is in the habitable range.' : 'It is outside the habitable range.'}`);
    if (nearest.type === 'blackhole') setHint(`A black hole of mass ${nearest.mass.toFixed(2)}. Its disk glows at ${nearest.lum.toFixed(2)} and fades unless fed. Hawking radiation is slowly shrinking it, and it shrinks faster as it gets smaller.`);
    if (nearest.type === 'structure') setHint(`A structure with order ${nearest.order.toFixed(2)}. It needs a nearby star to keep going.`);
    return;
  }

  if (tool === 'build') {
    if (nearest) return setHint('Too close to something else. Pick an open spot.');
    const sb = makeBody('structure', nx, ny);
    bodies.push(sb);
    attachStructure(sb);
    ripple(nx, ny, '111, 191, 160', 900, 30);
    S += 1;
    addLog('You built a structure. Its order is paid for by heat it radiates into the universe.');
    return;
  }

  if (tool === 'shield') {
    if (!nearest || nearest.type !== 'planet') return setHint('Click a planet to shield it.');
    nearest.shielded = true;
    nearest.shieldT = 12;
    ripple(nearest.x, nearest.y, '236, 230, 214', 900, 26);
    S += 2;
    addLog('You shield a planet. Its temperature holds steady, but the shield gives off energy as heat.');
    return;
  }

  if (tool === 'feed') {
    if (!nearest || nearest.type !== 'blackhole') return setHint('Click a black hole to feed it.');
    nearest.disk = Math.min(2.2, nearest.disk + 1.0);
    nearest.mass += 0.3;
    ripple(nearest.x, nearest.y, '224, 112, 58', 1600, 90, 3, 300);
    S += 3;
    addLog('You feed a black hole. Its disk blazes and warms everything nearby, but infalling matter makes entropy faster than anything else.');
    return;
  }

  if (tool === 'boost') {
    if (!nearest || nearest.type !== 'star' || nearest.dead) return setHint('Click a living star to boost it.');
    nearest.boost = 6;
    ripple(nearest.x, nearest.y, '224, 112, 58', 1800, 110, 3, 400);
    nearest.fuel -= 5;
    S += 2;
    addLog('You boost a star. It burns brighter and warms its neighbors, but it burns through fuel faster.');
  }
});

// Controls: pause, speed, tool selection, begin, restart.
function setupControls() {
  document.getElementById('playBtn').onclick = () => {
    running = !running;
    document.getElementById('playBtn').textContent = running ? 'Pause' : 'Play';
  };

  document.querySelectorAll('.speed').forEach(b => {
    b.onclick = () => { speed = Number(b.dataset.speed); updateButtons(); };
  });

  document.querySelectorAll('.tool').forEach(b => {
    b.onclick = () => {
      tool = b.dataset.tool;
      updateButtons();
      const hints = {
        inspect: 'Click any body to learn about it.',
        build: 'Click empty space to build a structure. It will only survive near a star.',
        shield: 'Click a planet to shield it from cooling. It costs entropy.',
        boost: 'Click a star to boost its output. It burns fuel faster.',
        feed: 'Click a black hole to feed its disk. It warms nearby planets and structures, but costs entropy.'
      };
      setHint(hints[tool]);
    };
  });

  document.getElementById('beginBtn').onclick = () => {
    started = true;
    audioStart();
    document.getElementById('introOverlay').classList.remove('show');
  };
  document.getElementById('orbitBtn').onclick = e => {
    showOrbits = !showOrbits;
    e.currentTarget.classList.toggle('on', showOrbits);
  };
  document.getElementById('soundBtn').onclick = toggleSound;
  document.getElementById('restartBtn').onclick = init;
  document.getElementById('endRestart').onclick = init;
}