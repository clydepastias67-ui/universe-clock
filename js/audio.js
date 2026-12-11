// Ambient sound, generated with the Web Audio API so no audio files are needed.
// Browsers only allow sound after a user gesture, so it starts when the player clicks Begin.

const audio = {
  ctx: null,
  master: null,
  lowpass: null,
  oscs: [],
  hissGain: null,
  enabled: true
};
const AUDIO_VOL = 0.9;

function audioStart() {
  if (audio.ctx) return;
  const AC = window.AudioContext || window.webkitAudioContext;
  if (!AC) return;

  const ac = new AC();
  audio.ctx = ac;
  if (ac.state === 'suspended') ac.resume();

  audio.master = ac.createGain();
  audio.master.gain.value = 0;
  audio.master.connect(ac.destination);

  // Low-pass filter: the sound gets darker as the universe cools
  audio.lowpass = ac.createBiquadFilter();
  audio.lowpass.type = 'lowpass';
  audio.lowpass.frequency.value = 900;
  audio.lowpass.connect(audio.master);

  // Drone: two close low tones that beat against each other, plus a higher triangle tone
  const droneGain = ac.createGain();
  droneGain.gain.value = 0.12;
  droneGain.connect(audio.lowpass);

  [55, 55.6, 82.5].forEach((f, i) => {
    const osc = ac.createOscillator();
    osc.type = i === 2 ? 'triangle' : 'sine';
    osc.frequency.value = f;
    const g = ac.createGain();
    g.gain.value = i === 2 ? 0.4 : 1;
    osc.connect(g);
    g.connect(droneGain);
    osc.start();
    audio.oscs.push(osc);
  });

  // Slow swell: the drone breathes in and out
  const lfo = ac.createOscillator();
  lfo.frequency.value = 0.08;
  const lfoDepth = ac.createGain();
  lfoDepth.gain.value = 0.04;
  lfo.connect(lfoDepth);
  lfoDepth.connect(droneGain.gain);
  lfo.start();

  // Hiss: looping noise through a band-pass filter, like thin space wind
  const buf = ac.createBuffer(1, ac.sampleRate * 2, ac.sampleRate);
  const data = buf.getChannelData(0);
  for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
  const noise = ac.createBufferSource();
  noise.buffer = buf;
  noise.loop = true;
  const band = ac.createBiquadFilter();
  band.type = 'bandpass';
  band.frequency.value = 1200;
  band.Q.value = 0.4;
  audio.hissGain = ac.createGain();
  audio.hissGain.gain.value = 0.02;
  noise.connect(band);
  band.connect(audio.hissGain);
  audio.hissGain.connect(audio.master);
  noise.start();

  // Fade in unless the player muted before clicking Begin
  setSoundEnabled(audio.enabled, 1.5);
}

// Called once per frame with the universe's age in eons.
function audioUpdate(time) {
  if (!audio.ctx) return;
  const p = clamp01(time / MAX_T);
  const now = audio.ctx.currentTime;
  audio.lowpass.frequency.setTargetAtTime(900 - p * 650, now, 0.5);
  audio.oscs[0].frequency.setTargetAtTime(55 * (1 - 0.12 * p), now, 1);
  audio.oscs[1].frequency.setTargetAtTime(55.6 * (1 - 0.12 * p), now, 1);
  audio.hissGain.gain.setTargetAtTime(0.02 * (1 - 0.6 * p), now, 1);
}

function setSoundEnabled(on, fade = 0.3) {
  audio.enabled = on;
  if (audio.master) audio.master.gain.setTargetAtTime(on ? AUDIO_VOL : 0, audio.ctx.currentTime, fade);
}

function toggleSound() {
  setSoundEnabled(!audio.enabled);
  const btn = document.getElementById('soundBtn');
  btn.textContent = audio.enabled ? 'Sound on' : 'Sound off';
  btn.classList.toggle('on', audio.enabled);
}