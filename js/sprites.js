// Random events. Each event offers two choices with different entropy costs.

// Events can list what they need (a living star, a planet). One that can't happen right now is skipped.
function pickEvent() {
  const ok = ev => !ev.needs || ev.needs();
  if (!EVENTS.some(ok)) return null;
  for (let tries = 0; tries < 2; tries++) {
    if (eventQueue.length === 0) eventQueue = EVENTS.slice().sort(() => Math.random() - 0.5);
    for (let i = eventQueue.length - 1; i >= 0; i--) {
      if (ok(eventQueue[i])) return eventQueue.splice(i, 1)[0];
    }
    eventQueue = [];
  }
  return null;
}

function pickStar() {
  const alive = bodies.filter(b => b.type === 'star' && !b.dead);
  return alive.length ? alive[Math.floor(Math.random() * alive.length)] : null;
}

function triggerEvent() {
  const ev = pickEvent();
  if (!ev) { nextEvent = t + 3; return; }   // nothing can happen right now, so try again soon
  eventOpen = true;
  document.getElementById('eventTitle').textContent = ev.title;
  document.getElementById('eventText').textContent = ev.text;
  const choices = document.getElementById('eventChoices');
  choices.innerHTML = '';
  for (const c of ev.choices) {
    const btn = document.createElement('button');
    btn.textContent = c.label;
    btn.onclick = () => {
      c.fn();
      eventOpen = false;
      document.getElementById('eventOverlay').classList.remove('show');
      nextEvent = t + 7 + Math.random() * 6;
    };
    choices.appendChild(btn);
  }
  document.getElementById('eventOverlay').classList.add('show');
}

const EVENTS = [
  {
    title: 'A star runs low',
    needs: () => !!pickStar(),
    text: 'One of the stars is nearly out of fuel. Its planets are already cooling.',
    choices: [
      { label: 'Let it burn down', fn: () => {
          const s = pickStar();
          if (s) { s.fuel = Math.min(s.fuel, 3); burnDown(s); }
          S += 3;
          addLog('You let the star burn down. Its energy spreads outward as heat.');
      }},
      { label: 'Feed it a nearby nebula', fn: () => {
          const s = pickStar();
          if (s) { s.fuel += 30; nebulaFeed(s); }
          S += 6;
          addLog('Gas from a nearby cloud keeps the star alive, but it pours its light into the surrounding space.');
      }}
    ]
  },
  {
    title: 'A gas cloud begins to collapse',
    text: 'A cloud of gas has started pulling itself inward under its own gravity.',
    choices: [
      { label: 'Let it condense into a star', fn: () => {
          const ns = makeBody('star', rand(0.1, 0.9), rand(0.1, 0.9));
          bodies.push(ns);
          condense(ns);
          S += 2;
          addLog('A new star ignites. Order appears here, and the energy released by the collapse spreads outward.');
      }},
      { label: 'Scatter the cloud', fn: () => {
          scatterGas();
          S += 4;
          addLog('You scatter the cloud. Nothing condenses, and the gas spreads even thinner.');
      }}
    ]
  },
  {
    title: 'A cosmic ray storm',
    needs: () => bodies.some(b => b.type === 'planet'),
    text: 'High-energy particles are sweeping across the planets. Their surfaces are about to take a beating.',
    choices: [
      { label: 'Shield every planet', fn: () => {
          stormFx();
          bodies.filter(b => b.type === 'planet').forEach(p => {
            p.shielded = true;
            p.shieldT = 10;
            ripple(p.x, p.y, '236, 230, 214', 900, 26);
          });
          S += 5;
          addLog('Planets are shielded. The shields absorb the storm and release its energy as heat.');
      }},
      { label: 'Ride it out', fn: () => {
          const ps = bodies.filter(b => b.type === 'planet');
          stormFx();
          if (ps.length) {
            const p = ps[Math.floor(Math.random() * ps.length)];
            p.temp *= 0.5;
            p.order *= 0.5;
            ripple(p.x, p.y, '120, 170, 230', 1200, 40, 2, 300);
          }
          S += 1;
          addLog('The storm hits one planet hard, and its temperature drops sharply.');
      }}
    ]
  }
];