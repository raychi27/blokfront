// Gesynthetiseerde geluiden (geen externe bestanden): schoten met galm, ruimtelijk geluid voor bots.
import { G, clamp, rand } from './util.js';

let ac = null, master, noiseBuf, verb, verbIn, dry;
export function audioInit() {
  try {
    if (!ac) {
      ac = new (window.AudioContext || window.webkitAudioContext)();
      master = ac.createGain(); master.gain.value = G.settings.sound ? 0.6 : 0;
      const comp = ac.createDynamicsCompressor(); comp.threshold.value = -14; comp.ratio.value = 6;
      master.connect(comp).connect(ac.destination);
      noiseBuf = ac.createBuffer(1, ac.sampleRate * 2, ac.sampleRate);
      const d = noiseBuf.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
      // kunstmatige galm (impulsrespons van een hal)
      const len = ac.sampleRate * 1.6, ir = ac.createBuffer(2, len, ac.sampleRate);
      for (let c = 0; c < 2; c++) { const x = ir.getChannelData(c); for (let i = 0; i < len; i++) x[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, 3.2); }
      verb = ac.createConvolver(); verb.buffer = ir; verbIn = ac.createGain(); verbIn.gain.value = 0.35; verbIn.connect(verb).connect(master);
      dry = ac.createGain(); dry.connect(master);
      // zacht achtergrondgezoem van de basis
      const s = ac.createBufferSource(), f = ac.createBiquadFilter(), g = ac.createGain();
      s.buffer = noiseBuf; s.loop = true; f.type = 'lowpass'; f.frequency.value = 220; g.gain.value = 0.045; s.connect(f).connect(g).connect(master); s.start();
      const o = ac.createOscillator(), og = ac.createGain(); o.frequency.value = 55; og.gain.value = 0.012; o.connect(og).connect(master); o.start();
    }
    if (ac.state === 'suspended') ac.resume();
  } catch (e) { ac = null; }
}
export function setVolume() { if (master) master.gain.value = G.settings.sound ? 0.6 : 0; }

function out(pan, wet) {
  const g = ac.createGain(); let node = g;
  if (pan !== undefined && ac.createStereoPanner) { const p = ac.createStereoPanner(); p.pan.value = clamp(pan, -1, 1); g.connect(p); node = p; }
  node.connect(dry); if (wet) { const w = ac.createGain(); w.gain.value = wet; node.connect(w).connect(verbIn); }
  return g;
}
function nz(dest, t0, freq, dur, vol, type = 'lowpass', q = 0.8) {
  const s = ac.createBufferSource(), f = ac.createBiquadFilter(), g = ac.createGain();
  s.buffer = noiseBuf; f.type = type; f.frequency.value = freq; f.Q.value = q;
  g.gain.setValueAtTime(vol, t0); g.gain.exponentialRampToValueAtTime(0.0008, t0 + dur);
  s.connect(f).connect(g).connect(dest); s.start(t0, Math.random() * 1.5); s.stop(t0 + dur + 0.05);
}
function tn(dest, t0, f1, f2, dur, vol, type = 'sine') {
  const o = ac.createOscillator(), g = ac.createGain(); o.type = type;
  o.frequency.setValueAtTime(f1, t0); o.frequency.exponentialRampToValueAtTime(Math.max(20, f2), t0 + dur);
  g.gain.setValueAtTime(vol, t0); g.gain.exponentialRampToValueAtTime(0.0008, t0 + dur);
  o.connect(g).connect(dest); o.start(t0); o.stop(t0 + dur + 0.05);
}

// positie -> volume, panning en demping voor afstand
function spatial(pos) {
  if (!pos || !G.cam) return { vol: 1, pan: 0, far: 0 };
  const c = G.cam.position, dx = pos.x - c.x, dz = pos.z - c.z, d = Math.hypot(dx, dz, pos.y - c.y);
  const yaw = G.player ? G.player.yaw : 0;
  const rx = Math.cos(yaw), rz = -Math.sin(yaw);
  const pan = d > 0.5 ? (dx * rx + dz * rz) / d : 0;
  return { vol: clamp(1 / (1 + d * 0.09), 0.04, 1), pan: pan * 0.8, far: clamp(d / 60, 0, 1) };
}

// p = geluidsprofiel van een wapen
export function shot(p, pos, supp) {
  if (!ac || !G.settings.sound) return;
  const sp = spatial(pos), t = ac.currentTime, o = out(sp.pan, 0.55 + sp.far * 0.5), v = (pos ? 0.75 : 1) * sp.vol;
  if (supp) { nz(o, t, 1400, 0.09, 0.4 * v, 'bandpass', 1); tn(o, t, 300, 120, 0.06, 0.15 * v); return; }
  const lp = 1 - sp.far * 0.7;
  nz(o, t, 6000 * lp, 0.03, 0.55 * v, 'highpass', 0.5);            // knal
  nz(o, t, p.body * lp, p.len, 0.9 * v, 'bandpass', 0.9);           // lichaam
  tn(o, t, p.boom, p.boom * 0.35, p.len * 1.4, 0.7 * v);            // laag
  nz(o, t + 0.01, 700 * lp, p.len * 3.5, 0.28 * v, 'lowpass');      // staart
  if (p.mech) tn(o, t + 0.02, 2600, 2400, 0.02, 0.05 * v, 'square'); // mechaniek
}
export function sfx(name, pos) {
  if (!ac || !G.settings.sound) return;
  const sp = spatial(pos), t = ac.currentTime, o = out(sp.pan, 0.15), v = sp.vol;
  switch (name) {
    case 'hit': tn(o, t, 1700, 1500, 0.05, 0.12, 'triangle'); nz(o, t, 4000, 0.03, 0.1, 'highpass'); break;
    case 'head': tn(o, t, 2400, 2200, 0.07, 0.14, 'triangle'); tn(o, t + 0.03, 3200, 3000, 0.06, 0.08, 'triangle'); break;
    case 'kill': tn(o, t, 880, 860, 0.08, 0.1, 'square'); tn(o, t + 0.07, 1320, 1300, 0.12, 0.09, 'square'); break;
    case 'hurt': nz(o, t, 300, 0.25, 0.5, 'lowpass'); tn(o, t, 90, 50, 0.3, 0.3); break;
    case 'whiz': nz(o, t, 2500 + Math.random() * 1500, 0.18, 0.35, 'bandpass', 5); break;
    case 'impact': nz(o, t, 1800, 0.06, 0.25 * v, 'bandpass', 1.5); break;
    case 'metal': tn(o, t, 2400 + rand(0, 800), 1800, 0.12, 0.08 * v, 'triangle'); nz(o, t, 5000, 0.04, 0.12 * v, 'highpass'); break;
    case 'step': nz(o, t, 520, 0.07, 0.22 * v, 'lowpass'); nz(o, t, 2500, 0.02, 0.05 * v, 'highpass'); break;
    case 'land': nz(o, t, 300, 0.14, 0.4 * v, 'lowpass'); break;
    case 'slide': nz(o, t, 1000, 0.5, 0.25, 'bandpass', 0.6); break;
    case 'magout': tn(o, t, 700, 600, 0.03, 0.12, 'square'); nz(o, t, 2500, 0.05, 0.15, 'highpass'); break;
    case 'magin': nz(o, t, 1800, 0.04, 0.25, 'bandpass', 2); tn(o, t + 0.02, 400, 350, 0.04, 0.15, 'square'); break;
    case 'bolt': nz(o, t, 3000, 0.05, 0.22, 'bandpass', 2); nz(o, t + 0.09, 2200, 0.05, 0.25, 'bandpass', 2); break;
    case 'empty': tn(o, t, 1400, 1300, 0.03, 0.1, 'square'); break;
    case 'swap': nz(o, t, 2000, 0.08, 0.12, 'bandpass', 1); break;
    case 'shell': tn(o, t, 4000 + rand(0, 1500), 3500, 0.05, 0.03 * v, 'triangle'); break;
    case 'heli': for (let i = 0; i < 4; i++) nz(o, t + i * 0.11, 160, 0.07, 0.25 * v, 'lowpass'); break;
    case 'boom': nz(o, t, 250, 1.6, 0.9 * v); nz(o, t, 1500, 0.4, 0.5 * v); tn(o, t, 70, 25, 1.2, 0.6 * v); break;
    case 'ui': tn(o, t, 900, 900, 0.05, 0.05, 'triangle'); break;
    case 'win': [523, 659, 784, 1047].forEach((f, i) => tn(o, t + i * 0.13, f, f, 0.22, 0.08, 'triangle')); break;
    case 'lose': [440, 392, 330, 262].forEach((f, i) => tn(o, t + i * 0.16, f, f, 0.25, 0.08, 'triangle')); break;
    case 'spawn': tn(o, t, 300, 900, 0.25, 0.06, 'sine'); break;
    case 'throw': nz(o, t, 900, 0.18, 0.2 * v, 'bandpass', 1.2); break;
    case 'pin': tn(o, t, 3200, 3000, 0.04, 0.08, 'triangle'); tn(o, t + 0.06, 2600, 2500, 0.03, 0.06, 'triangle'); break;
    case 'bounce': tn(o, t, 900 + rand(0, 400), 600, 0.05, 0.12 * v, 'triangle'); break;
    case 'beep': tn(o, t, 2000, 2000, 0.06, 0.08 * v, 'square'); break;
    case 'flash': nz(o, t, 3000, 0.5, 0.9 * v, 'highpass'); tn(o, t, 180, 60, 0.4, 0.6 * v); break;
    case 'ring': tn(o, t, 3800, 3800, 3, 0.05, 'sine'); break;
    case 'heal': [523, 784, 1047].forEach((f, i) => tn(o, t + i * 0.07, f, f * 1.02, 0.25, 0.07 * v, 'sine')); break;
    case 'stim': nz(o, t, 2500, 0.15, 0.2, 'bandpass', 3); tn(o, t + 0.1, 400, 900, 0.4, 0.08, 'sine'); break;
    case 'ult': tn(o, t, 200, 800, 0.6, 0.15, 'sawtooth'); tn(o, t + 0.1, 400, 1600, 0.5, 0.08, 'square'); break;
    case 'stepQ': nz(o, t, 420, 0.05, 0.07 * v, 'lowpass'); break;
    case 'boost': nz(o, t, 900, 0.5, 0.5 * v, 'bandpass', 0.6); tn(o, t, 120, 420, 0.45, 0.22 * v, 'sawtooth'); nz(o, t, 3500, 0.12, 0.25 * v, 'highpass'); break;
    case 'dash': nz(o, t, 2200, 0.16, 0.35 * v, 'bandpass', 1.4); nz(o, t + 0.02, 700, 0.18, 0.18 * v, 'bandpass', 1); break;
    case 'charge': nz(o, t, 500, 0.6, 0.35 * v, 'lowpass'); tn(o, t, 90, 160, 0.5, 0.25 * v, 'sawtooth'); break;
    case 'pulse': tn(o, t, 1400, 300, 0.9, 0.14 * v, 'sine'); tn(o, t + 0.05, 700, 150, 1.1, 0.1 * v, 'sine'); break;
    case 'crate': nz(o, t, 300, 0.18, 0.45 * v, 'lowpass'); tn(o, t + 0.05, 160, 110, 0.15, 0.2 * v, 'square'); break;
    case 'wall': nz(o, t, 220, 0.55, 0.6 * v, 'lowpass'); tn(o, t, 60, 40, 0.5, 0.45 * v); nz(o, t + 0.1, 1200, 0.2, 0.15 * v, 'bandpass', 1); break;
    case 'crumble': nz(o, t, 400, 0.8, 0.7 * v, 'lowpass'); for (let i = 0; i < 4; i++) nz(o, t + 0.08 * i, 1400 + rand(0, 800), 0.07, 0.22 * v, 'bandpass', 2); break;
    case 'ready': tn(o, t, 660, 660, 0.1, 0.08, 'triangle'); tn(o, t + 0.1, 990, 990, 0.18, 0.08, 'triangle'); break;
    case 'streak': [440, 554, 659, 880].forEach((f, i) => tn(o, t + i * 0.09, f, f, 0.16, 0.08, 'square')); break;
    case 'jet': nz(o, t, 600, 2.2, 0.6, 'bandpass', 0.5); tn(o, t, 300, 120, 2, 0.15, 'sawtooth'); break;
    case 'knife': nz(o, t, 4000, 0.12, 0.18, 'bandpass', 4); break;
    case 'glass': nz(o, t, 5200, 0.35, 0.45 * v, 'highpass'); for (let i = 0; i < 5; i++) tn(o, t + 0.03 + i * 0.045, 2600 + rand(0, 2400), 2000, 0.07, 0.05 * v, 'triangle'); break;
    case 'zip': nz(o, t, 2400, 0.6, 0.12 * v, 'bandpass', 2); break;
    case 'burn': nz(o, t, 700, 0.5, 0.2 * v, 'lowpass'); break;
    case 'smoke': nz(o, t, 1200, 1.4, 0.3 * v, 'bandpass', 0.7); break;
    case 'drone': tn(o, t, 180, 220, 0.6, 0.05 * v, 'sawtooth'); break;
    case 'alarm': tn(o, t, 620, 880, 0.45, 0.07 * v, 'square'); tn(o, t + 0.5, 880, 620, 0.45, 0.07 * v, 'square'); break;
    case 'wind': nz(o, t, 420, 2.6, 0.22 * v, 'bandpass', 0.6); break;
    case 'power': tn(o, t, 220, 40, 1.2, 0.18 * v, 'sawtooth'); nz(o, t, 300, 0.4, 0.3 * v, 'lowpass'); break;
    case 'thunder': nz(o, t, 140, 2.8, 0.9 * v, 'lowpass'); nz(o, t + 0.1, 600, 0.4, 0.4 * v, 'lowpass'); break;
    case 'horn': tn(o, t, 110, 108, 2.2, 0.22 * v, 'sawtooth'); tn(o, t, 165, 162, 2.2, 0.12 * v, 'sawtooth'); break;
  }
}
