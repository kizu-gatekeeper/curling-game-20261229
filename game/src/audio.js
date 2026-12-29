// Synthesised rink audio: granite rumble, stone clacks, brush swishes,
// score chimes and a soft crowd bed. No audio files, all WebAudio.

let ctx = null;
let master = null;
let rumbleGain = null;
let brushGain = null;
let muted = false;

export function initAudio() {
  if (ctx) return;
  const AC = window.AudioContext || window.webkitAudioContext;
  if (!AC) return;
  ctx = new AC();
  master = ctx.createGain();
  master.gain.value = muted ? 0 : 0.55;
  master.connect(ctx.destination);
  startRumble();
  startBrush();
}

export function setMuted(value) {
  muted = value;
  if (master) master.gain.value = muted ? 0 : 0.55;
}

export function isMuted() {
  return muted;
}

function noiseBuffer(seconds) {
  const buffer = ctx.createBuffer(1, ctx.sampleRate * seconds, ctx.sampleRate);
  const data = buffer.getChannelData(0);
  for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
  return buffer;
}

function startRumble() {
  const source = ctx.createBufferSource();
  source.buffer = noiseBuffer(2);
  source.loop = true;
  const filter = ctx.createBiquadFilter();
  filter.type = 'lowpass';
  filter.frequency.value = 240;
  rumbleGain = ctx.createGain();
  rumbleGain.gain.value = 0;
  source.connect(filter).connect(rumbleGain).connect(master);
  source.start();
}

function startBrush() {
  const source = ctx.createBufferSource();
  source.buffer = noiseBuffer(1.5);
  source.loop = true;
  const filter = ctx.createBiquadFilter();
  filter.type = 'bandpass';
  filter.frequency.value = 2600;
  filter.Q.value = 0.8;
  brushGain = ctx.createGain();
  brushGain.gain.value = 0;
  source.connect(filter).connect(brushGain).connect(master);
  source.start();
}

// Called every frame with the fastest stone speed and the brush effort.
export function updateSlideAudio(speed, sweep) {
  if (!ctx) return;
  const t = ctx.currentTime;
  rumbleGain.gain.setTargetAtTime(Math.min(0.22, speed / 2600), t, 0.08);
  brushGain.gain.setTargetAtTime(sweep * 0.14, t, 0.05);
}

export function playClack(force) {
  if (!ctx) return;
  const t = ctx.currentTime;
  const osc = ctx.createOscillator();
  osc.type = 'triangle';
  osc.frequency.setValueAtTime(1900 + Math.random() * 500, t);
  osc.frequency.exponentialRampToValueAtTime(700, t + 0.07);
  const gain = ctx.createGain();
  const level = Math.min(0.5, 0.08 + force / 900);
  gain.gain.setValueAtTime(level, t);
  gain.gain.exponentialRampToValueAtTime(0.001, t + 0.12);
  osc.connect(gain).connect(master);
  osc.start(t);
  osc.stop(t + 0.14);
  const noise = ctx.createBufferSource();
  noise.buffer = noiseBuffer(0.05);
  const noiseGain = ctx.createGain();
  noiseGain.gain.setValueAtTime(level * 0.7, t);
  noiseGain.gain.exponentialRampToValueAtTime(0.001, t + 0.05);
  noise.connect(noiseGain).connect(master);
  noise.start(t);
}

export function playRelease() {
  if (!ctx) return;
  const t = ctx.currentTime;
  const osc = ctx.createOscillator();
  osc.type = 'sine';
  osc.frequency.setValueAtTime(320, t);
  osc.frequency.exponentialRampToValueAtTime(140, t + 0.18);
  const gain = ctx.createGain();
  gain.gain.setValueAtTime(0.12, t);
  gain.gain.exponentialRampToValueAtTime(0.001, t + 0.2);
  osc.connect(gain).connect(master);
  osc.start(t);
  osc.stop(t + 0.22);
}

function tone(freq, start, length, level, type = 'sine') {
  const osc = ctx.createOscillator();
  osc.type = type;
  osc.frequency.value = freq;
  const gain = ctx.createGain();
  gain.gain.setValueAtTime(0, start);
  gain.gain.linearRampToValueAtTime(level, start + 0.02);
  gain.gain.exponentialRampToValueAtTime(0.001, start + length);
  osc.connect(gain).connect(master);
  osc.start(start);
  osc.stop(start + length + 0.05);
}

export function playScore(points) {
  if (!ctx) return;
  const t = ctx.currentTime;
  const scale = [523.25, 587.33, 659.25, 783.99, 880, 1046.5];
  for (let i = 0; i < Math.min(points, 6); i++) {
    tone(scale[i], t + i * 0.13, 0.5, 0.16, 'triangle');
  }
}

export function playBlank() {
  if (!ctx) return;
  tone(392, ctx.currentTime, 0.4, 0.1, 'triangle');
  tone(329.63, ctx.currentTime + 0.18, 0.55, 0.1, 'triangle');
}

export function playFanfare() {
  if (!ctx) return;
  const t = ctx.currentTime;
  const notes = [523.25, 659.25, 783.99, 1046.5, 783.99, 1046.5];
  notes.forEach((freq, i) => tone(freq, t + i * 0.16, 0.7, 0.18, 'triangle'));
  // A little crowd swell under the fanfare.
  const source = ctx.createBufferSource();
  source.buffer = noiseBuffer(2.2);
  const filter = ctx.createBiquadFilter();
  filter.type = 'bandpass';
  filter.frequency.value = 900;
  const gain = ctx.createGain();
  gain.gain.setValueAtTime(0, t);
  gain.gain.linearRampToValueAtTime(0.12, t + 0.4);
  gain.gain.exponentialRampToValueAtTime(0.001, t + 2.1);
  source.connect(filter).connect(gain).connect(master);
  source.start(t);
}

export function playClick() {
  if (!ctx) return;
  tone(880, ctx.currentTime, 0.08, 0.06, 'square');
}

export function playWhistle() {
  if (!ctx) return;
  const t = ctx.currentTime;
  const osc = ctx.createOscillator();
  osc.type = 'sine';
  osc.frequency.setValueAtTime(2100, t);
  osc.frequency.linearRampToValueAtTime(2350, t + 0.12);
  const gain = ctx.createGain();
  gain.gain.setValueAtTime(0.07, t);
  gain.gain.exponentialRampToValueAtTime(0.001, t + 0.22);
  osc.connect(gain).connect(master);
  osc.start(t);
  osc.stop(t + 0.25);
}
