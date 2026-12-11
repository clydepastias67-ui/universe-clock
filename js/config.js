// Shared constants and helpers. Loaded first, so every other file can use these.

const MAX_T = 100;
const VOID = '#0a0c16';
const COLLAPSE_MS = 1400;
const REDUCED = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
const BANG_MS = REDUCED ? 1 : 3200;

const canvas = document.getElementById('c');
let ctx = canvas.getContext('2d');   // reassigned briefly by inspect.js to draw the close-up

// Big bang and startup state. "started" flips to true when the player clicks Begin.
let bangStart = performance.now();
let bangDoneAt = null;
let started = false;

const rand = (a, b) => a + Math.random() * (b - a);
const dist = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
const clamp01 = x => Math.min(1, Math.max(0, x));
const easeOut = x => 1 - Math.pow(1 - x, 3);