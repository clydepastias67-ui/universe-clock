// Entry point. Loaded last, after every other file has defined its functions.

function resize() {
  const dpr = window.devicePixelRatio || 1;
  canvas.width = innerWidth * dpr;
  canvas.height = innerHeight * dpr;
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
}
window.addEventListener('resize', resize);

window.addEventListener('keydown', e => {
  if (e.code === 'Space' && started && !eventOpen && !over) {
    e.preventDefault();
    document.getElementById('playBtn').click();
  }
});

let last = performance.now();
function frame(now) {
  const dtReal = Math.min(0.1, (now - last) / 1000);
  last = now;

  // End the big bang once its time has passed, then reveal the HUD and intro panel.
  if (bangDoneAt === null && now - bangStart >= BANG_MS) {
    bangDoneAt = now;
    document.getElementById('wrap').classList.remove('booting');
    document.getElementById('introOverlay').classList.add('show');
  }

  if (started && running && !eventOpen && !over) {
    step(dtReal * speed * 0.5);
    if (t >= nextEvent && t < MAX_T) triggerEvent();
    if (t >= MAX_T) endGame();
  }

  try { draw(); } catch (err) { if (!frame.failed) { frame.failed = true; console.error('draw failed', err); } }
  try { updateInspect(); } catch (err) { console.error('inspect failed', err); closeInspect(); }
  updateHUD();
  try { audioUpdate(t); } catch (err) { console.error('audio failed', err); }
  requestAnimationFrame(frame);
}

resize();
setupControls();
init();
requestAnimationFrame(frame);