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
  let verdict;
  if (peakOrder > 4 && structures > 0) verdict = 'You built real pockets of order that held on for a long time. Each one cost the universe more entropy than it saved, which is exactly how the second law works.';
  else if (peakOrder > 1) verdict = 'You kept some order alive for a while, but the universe won in the end. Entropy always wins, it just takes its time.';
  else verdict = 'Almost nothing you did lasted. Without energy flowing through a system, order falls apart, and the universe slid toward uniform heat.';

  document.getElementById('endText').innerHTML =
    `Total entropy reached <strong>${S.toFixed(1)}</strong>.<br>` +
    `Your peak local order was <strong>${peakOrder.toFixed(1)}</strong>.<br>` +
    `Structures still standing: <strong>${structures}</strong>. Living planets: <strong>${lifePlanets}</strong>.<br><br>` +
    verdict;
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
    if (!nearest) return setHint('Empty space. Nothing is here.');
    if (nearest.type === 'star') setHint(nearest.dead ? 'A dead star. Its fuel is gone.' : `A star with ${nearest.fuel.toFixed(0)} fuel left. ${nearest.boost > 0 ? 'It is currently boosted.' : ''}`);
    if (nearest.type === 'planet') setHint(`A planet at temperature ${nearest.temp.toFixed(2)}. ${nearest.shielded ? 'It is shielded.' : ''} ${nearest.temp > 0.35 && nearest.temp < 0.75 ? 'It is in the habitable range.' : 'It is outside the habitable range.'}`);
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
        boost: 'Click a star to boost its output. It burns fuel faster.'
      };
      setHint(hints[tool]);
    };
  });

  document.getElementById('beginBtn').onclick = () => {
    started = true;
    document.getElementById('introOverlay').classList.remove('show');
  };
  document.getElementById('restartBtn').onclick = init;
  document.getElementById('endRestart').onclick = init;
}