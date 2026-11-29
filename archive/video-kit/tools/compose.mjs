// Composes the music bed of ONE video: every video has its own music (user's rule,
// 2026-11-11). Everything is synthesised here (no samples, no licence to check).
//
// A score sheet (04_audio/music.json in the video's folder) gives the palette, the key, the
// tempo, the chords and one part per chapter, played with the chapter's emotion. Two palettes:
//   "glass" (warm pads, glass bells, plucked pulse) - calm, curious
//   "synth" (futuristic suspense: detuned analog pads that pump with the kick, a 16th-note
//            sequencer whose filter opens across each part, a throbbing bass on the tonic,
//            BRAAM hits, a ticking clock, digital glitches, a dissonant high shimmer, an
//            FM-bell / analog-lead motif that never fully resolves)
// and in both, per emotion:
//   tension  pulse, ticks, bass, a low drone       wonder   open pad, the tune, sparkles
//   anger    driving bass, fast pulse, kick         sadness  pad and a slow, sparse tune
//   surprise pulse, the tune an octave up           fear     drone, heartbeat, quiet pulse
//   relief   bright chords, pulse, tune, kick        neutral  pad and pulse
// The seed writes the tune (two videos never share a melody); the music runs the whole film
// (no loop), each part starts on the bar line nearest its chapter, a soft swell leads into a
// stronger part, and the last chord rings out. Loudness matches the old bed (about -23.5 LUFS),
// so the compositions keep volume={0.1}.
//
// Usage: node compose.mjs <music.json> <out.wav>
//   then for the engine: ffmpeg -i out.wav -b:a 192k engine/public/music/<video>.mp3

import {readFileSync, writeFileSync} from 'node:fs';

const [sheetPath, out] = process.argv.slice(2);
if (!out) throw new Error('usage: node compose.mjs <music.json> <out.wav>');
const S = JSON.parse(readFileSync(sheetPath, 'utf8').replace(/^﻿/, ''));
const RATE = 44100;
const seconds = S.seconds;
const n = Math.round(seconds * RATE);
const TAU = Math.PI * 2;
const BEAT = 60 / S.bpm;
const BAR = 4 * BEAT;
const midi = (m) => 440 * 2 ** ((m - 69) / 12);

// two random streams: the tunes (seeded by the video), the noise (never changes the tunes)
let seed = S.seed >>> 0 || 1;
const rnd = () => ((seed = (seed * 1664525 + 1013904223) >>> 0), seed / 4294967296);
const pick = (a) => a[Math.floor(rnd() * a.length)];
let nseed = 77;
const noise = () => ((nseed = (nseed * 1103515245 + 12345) >>> 0), (nseed / 4294967296) * 2 - 1);

// the mix: left, right, and two sends (reverb, ping-pong delay)
const L = new Float32Array(n);
const R = new Float32Array(n);
const REV = new Float32Array(n);
const DEL = new Float32Array(n);
// the kick's sidechain: pads and sequencer dip under each kick and swell back (the "pump")
const DUCK = new Float32Array(n).fill(1);

const play = (at, len, gen, {pan = 0, rev = 0.25, del = 0, gain = 1, duck = false} = {}) => {
  const i0 = Math.round(at * RATE);
  const m = Math.round(len * RATE);
  const gl = Math.cos(((pan + 1) * Math.PI) / 4) * gain;
  const gr = Math.sin(((pan + 1) * Math.PI) / 4) * gain;
  for (let k = 0; k < m; k++) {
    const i = i0 + k;
    if (i >= n) break;
    let v = gen(k / RATE);
    if (i < 0) continue;
    if (duck) v *= DUCK[i];
    L[i] += v * gl;
    R[i] += v * gr;
    REV[i] += v * rev * gain;
    DEL[i] += v * del * gain;
  }
};

// band-limited wavetables (no aliasing) read by phase accumulators
const SIZE = 4096;
const table = (harm) => {
  const t = new Float32Array(SIZE + 1);
  for (let i = 0; i <= SIZE; i++) for (const [h, a] of harm) t[i] += a * Math.sin((TAU * h * i) / SIZE);
  const peak = t.reduce((p, v) => Math.max(p, Math.abs(v)), 0);
  return t.map((v) => v / peak);
};
const SAW = table(Array.from({length: 12}, (_, k) => [k + 1, 1 / (k + 1)]));
const TRI = table([1, 3, 5, 7, 9].map((h, k) => [h, (k % 2 ? -1 : 1) / (h * h)]));
const SINE = table([[1, 1]]);
const SQR = table([1, 3, 5, 7, 9, 11, 13].map((h) => [h, 1 / h]));
const osc = (tab) => {
  let ph = 0;
  return (f) => {
    ph += f / RATE;
    ph -= Math.floor(ph);
    const x = ph * SIZE;
    const i = x | 0;
    return tab[i] + (tab[i + 1] - tab[i]) * (x - i);
  };
};
// attack, then hold, then release at the end of the note
const env = (t, len, a, r) => Math.min(1, t / a) * Math.min(1, Math.max(0, (len - t) / r));

// instruments
const pad = (f, len, amp, bright) => {
  const o = [osc(SAW), osc(SAW), osc(TRI)];
  let lp = 0;
  let lp2 = 0;
  return (t) => {
    const cut = (500 + 1700 * bright) * (0.85 + 0.15 * Math.sin(TAU * 0.11 * t));
    const a = 1 - Math.exp((-TAU * cut) / RATE);
    const x = (o[0](f * 0.9965) + o[1](f * 1.0035) + 0.8 * o[2](f)) / 2.8;
    lp += a * (x - lp);
    lp2 += a * (lp - lp2); // two poles: a softer, rounder pad
    return lp2 * env(t, len, 1.4, 1.8) * amp;
  };
};
const bell = (f, amp) => (t) =>
  (Math.sin(TAU * f * t) * Math.exp(-t * 2) +
    0.32 * Math.sin(TAU * f * 2.76 * t) * Math.exp(-t * 5) +
    0.16 * Math.sin(TAU * f * 5.4 * t) * Math.exp(-t * 9) +
    0.07 * Math.sin(TAU * f * 8.93 * t) * Math.exp(-t * 15)) *
  Math.min(1, t / 0.003) *
  amp;
const pluck = (f, amp, decay) => {
  const a = osc(TRI);
  const b = osc(SAW);
  return (t) => (a(f) * Math.exp(-t * decay) + 0.3 * b(f) * Math.exp(-t * decay * 3.5)) * Math.min(1, t / 0.002) * amp;
};
const bass = (f, len, amp) => {
  const a = osc(SINE);
  const b = osc(TRI);
  // the octave above makes the bass heard on a phone, the sine keeps it round
  return (t) => (0.8 * a(f) + 0.45 * b(f * 2) * Math.exp(-t * 3)) * env(t, len, 0.01, 0.08) * amp;
};
const drone = (f, len, amp) => {
  const a = osc(TRI);
  const b = osc(SINE);
  let lp = 0;
  return (t) => {
    lp += 0.02 * (a(f) - lp);
    return (lp + 0.35 * b(f / 2)) * env(t, len, 2.5, 3) * (0.75 + 0.25 * Math.sin(TAU * 0.07 * t)) * amp;
  };
};
const kick = (amp) => {
  let ph = 0;
  return (t) => {
    ph += (45 + 65 * Math.exp(-t * 28)) / RATE;
    return Math.sin(TAU * ph) * Math.exp(-t * 9) * amp;
  };
};
const tick = (amp) => {
  let prev = 0;
  return (t) => {
    const w = noise();
    const hp = w - prev;
    prev = w;
    return hp * Math.exp(-t * 70) * amp;
  };
};
const riser = (len, amp) => {
  let lp = 0;
  return (t) => {
    const k = Math.min(1, t / len);
    lp += (0.002 + 0.1 * k * k) * (noise() - lp);
    return lp * k * k * (k < 0.96 ? 1 : (1 - k) / 0.04) * amp;
  };
};
const impact = (amp) => {
  let ph = 0;
  let lp = 0;
  return (t) => {
    ph += (38 + 30 * Math.exp(-t * 6)) / RATE;
    lp += 0.05 * (noise() - lp);
    return (Math.sin(TAU * ph) * Math.exp(-t * 2.5) + 0.6 * lp * Math.exp(-t * 6)) * amp;
  };
};

// --- the "synth" palette ---
// a state-variable filter (Chamberlin): cutoff in Hz, damping 0.1 (resonant) .. 1.4 (soft)
const svf = (mode = 'low') => {
  let low = 0;
  let band = 0;
  return (x, cutoff, damp) => {
    const f = 2 * Math.sin((Math.PI * Math.min(cutoff, RATE / 8)) / RATE); // stays stable
    low += f * band;
    const high = x - low - damp * band;
    band += f * high;
    return mode === 'band' ? band : low;
  };
};
// five detuned saws through a slowly breathing filter (one side of the stereo pair)
const superPad = (f, len, amp, bright, detune) => {
  const o = detune.map(() => osc(SAW));
  const filt = svf();
  return (t) => {
    let x = 0;
    for (let k = 0; k < o.length; k++) x += o[k](f * 2 ** (detune[k] / 1200));
    const cut = (300 + 1900 * bright) * (0.8 + 0.2 * Math.sin(TAU * 0.09 * t));
    return filt(x / o.length, cut, 0.9) * env(t, len, 2, 2) * amp;
  };
};
// the sequencer: saw + square, a resonant filter that snaps open on each note
const seqNote = (f, amp, cut) => {
  const a = osc(SAW);
  const b = osc(SQR);
  const filt = svf();
  return (t) => filt(0.6 * a(f) + 0.4 * b(f * 1.003), cut * (0.5 + 1.8 * Math.exp(-t * 16)), 0.35) * Math.min(1, t / 0.002) * Math.exp(-t * 7) * amp;
};
// a throbbing bass: sine body, a filtered square bite
const pulseBass = (f, len, amp) => {
  const a = osc(SINE);
  const b = osc(SQR);
  const filt = svf();
  return (t) => (0.7 * a(f) + 0.5 * filt(b(f), 250 + 900 * Math.exp(-t * 20), 0.7)) * env(t, len, 0.004, 0.05) * Math.exp(-t * 3) * amp;
};
// BRAAM: low detuned saws, the filter opens then closes, a long tail
const braam = (f, amp) => {
  const o = [osc(SAW), osc(SAW), osc(SAW), osc(SAW)];
  const filt = svf();
  return (t) => {
    const x = (o[0](f * 0.993) + o[1](f) + o[2](f * 1.007) + 0.7 * o[3](f * 1.5)) / 3.7;
    return filt(x, 160 + 2200 * Math.min(1, t / 0.2) * Math.exp(-t * 1.3), 0.6) * env(t, 4, 0.03, 1.8) * amp;
  };
};
// FM bell: metallic, digital
const fmBell = (f, amp) => (t) => Math.sin(TAU * f * t + 2.2 * Math.exp(-t * 4) * Math.sin(TAU * f * 3.5 * t)) * Math.exp(-t * 1.6) * Math.min(1, t / 0.002) * amp;
// analog lead: square + saw, a little scoop into the note, vibrato that grows
const lead = (f, len, amp) => {
  const a = osc(SQR);
  const b = osc(SAW);
  const filt = svf();
  return (t) => {
    const ff = f * 2 ** ((-0.4 * Math.exp(-t * 25)) / 12) * (1 + 0.006 * Math.sin(TAU * 5.2 * t) * Math.min(1, Math.max(0, t - 0.25) / 0.3));
    return filt(0.55 * a(ff) + 0.45 * b(ff * 1.004), 800 + 1500 * Math.exp(-t * 3), 0.5) * env(t, len, 0.04, 0.3) * amp;
  };
};
// a clock: resonant noise clicks, tick (high) and tock (low)
const clock = (f, amp) => {
  const filt = svf('band');
  return (t) => filt(noise(), f, 0.06) * Math.exp(-t * 90) * amp;
};
// a digital glitch: a square blip, sample-and-held into 4 bits
const blip = (f, len, amp) => {
  let ph = 0;
  let held = 0;
  let k = 0;
  const hold = 3 + Math.floor((noise() + 1) * 3);
  return (t) => {
    ph += f / RATE;
    if (k++ % hold === 0) held = Math.round((Math.sign(Math.sin(TAU * ph)) * 0.6 + 0.4 * Math.sin(TAU * ph * 2.01)) * 4) / 4;
    return held * env(t, len, 0.001, 0.01) * amp;
  };
};
// a high dissonant shimmer (two notes a semitone apart, trembling): the unease of not knowing
const shimmer = (f, len, amp) => (t) =>
  (Math.sin(TAU * f * t) + Math.sin(TAU * f * 2 ** (1 / 12) * t) + 0.5 * Math.sin(TAU * f * 1.5 * t)) * (0.6 + 0.4 * Math.sin(TAU * 6.3 * t)) * env(t, len, 3, 3) * amp;

// harmony: the key's scale, and chords written as names ("Am", "Fmaj7", "E", "Bb")
const PC = {C: 0, 'C#': 1, Db: 1, D: 2, 'D#': 3, Eb: 3, E: 4, F: 5, 'F#': 6, Gb: 6, G: 7, 'G#': 8, Ab: 8, A: 9, 'A#': 10, Bb: 10, B: 11};
const QUAL = {'': [0, 4, 7], m: [0, 3, 7], 7: [0, 4, 7, 10], m7: [0, 3, 7, 10], maj7: [0, 4, 7, 11], sus2: [0, 2, 7], sus4: [0, 5, 7], add9: [0, 4, 7, 14], madd9: [0, 3, 7, 14], dim: [0, 3, 6]};
const SCALES = {major: [0, 2, 4, 5, 7, 9, 11], minor: [0, 2, 3, 5, 7, 8, 10], dorian: [0, 2, 3, 5, 7, 9, 10], phrygian: [0, 1, 3, 5, 7, 8, 10], lydian: [0, 2, 4, 6, 7, 9, 11], mixolydian: [0, 2, 4, 5, 7, 9, 10]};
const chord = (name) => {
  const m = /^([A-G][#b]?)(.*)$/.exec(name);
  if (!m || !(m[1] in PC) || !(m[2] in QUAL)) throw new Error(`unknown chord ${name}`);
  return {root: PC[m[1]], iv: QUAL[m[2]], pcs: QUAL[m[2]].map((i) => (PC[m[1]] + i) % 12)};
};
const [keyName, mode] = S.key.split(' ');
const TONIC = PC[keyName];
const SCALE = new Set(SCALES[mode].map((i) => (TONIC + i) % 12));
const inRange = (lo, hi, ok) => Array.from({length: hi - lo + 1}, (_, k) => lo + k).filter((m) => ok(m % 12));
const nearest = (m, pcs) => {
  for (let d = 0; d < 12; d++) for (const c of [m + d, m - d]) if (pcs.includes(((c % 12) + 12) % 12)) return c;
  return m;
};

// what plays in each emotion, per palette. Fields: pad (level) + padType, bright (filter),
// bass (beats) + bassType + pedal (stay on the tonic: suspense), pulse (notes per beat) +
// pulseType + pulseAmp + sweep (filter opens across the part), tick (per beat) + tickType,
// kick (beats) + duck (sidechain pump), tune ('normal' | 'slow' | 'high') + tuneVoice +
// resolve (end the phrase home or not), drone, sparkle + sparkleVoice, glitch (chance per
// 16th), shimmer, braam (a hit where the part begins)
const EIGHTHS = [0, 0.5, 1, 1.5, 2, 2.5, 3, 3.5];
const GLASS = {padType: 'warm', bassType: 'round', pulseType: 'pluck', tickType: 'hat', tuneVoice: 'bell', sparkleVoice: 'bell', resolve: true};
const SYNTH = {padType: 'super', bassType: 'pulse', pulseType: 'seq', tickType: 'clock', tuneVoice: 'fm', sparkleVoice: 'fm', resolve: false};
const PALETTES = {
  glass: {
    tension: {...GLASS, pad: 0.8, bright: 0.35, bass: [0, 2], pulse: 2, tick: 2, kick: [], tune: false, drone: true},
    wonder: {...GLASS, pad: 1, bright: 0.6, bass: [0], pulse: 2, pulseAmp: 0.6, tick: 0, kick: [], tune: 'normal', sparkle: true},
    anger: {...GLASS, pad: 0.75, bright: 0.3, bass: EIGHTHS, pulse: 4, tick: 4, kick: [0, 2], tune: false, drone: true},
    sadness: {...GLASS, pad: 1, bright: 0.4, bass: [0], pulse: 0, tick: 0, kick: [], tune: 'slow'},
    surprise: {...GLASS, pad: 0.8, bright: 0.55, bass: [0, 2], pulse: 2, tick: 2, kick: [], tune: 'high'},
    fear: {...GLASS, pad: 0.7, bright: 0.25, bass: [0], pulse: 4, pulseAmp: 0.5, tick: 0, kick: [0, 0.4], tune: false, drone: true},
    relief: {...GLASS, pad: 1, bright: 0.7, bass: [0, 2], pulse: 2, tick: 2, kick: [0], tune: 'normal'},
    neutral: {...GLASS, pad: 1, bright: 0.5, bass: [0], pulse: 2, tick: 0, kick: [], tune: false},
  },
  synth: {
    tension: {...SYNTH, pad: 0.7, bright: 0.25, bass: EIGHTHS, pedal: true, pulse: 4, pulseAmp: 0.8, sweep: true, tick: 1, kick: [], tune: false, drone: true, glitch: 0.05, shimmer: true},
    wonder: {...SYNTH, pad: 1, bright: 0.55, bass: [0], bassType: 'round', pulse: 2, pulseAmp: 0.55, tick: 0, kick: [], tune: 'normal', sparkle: true, glitch: 0.03},
    anger: {...SYNTH, pad: 0.75, bright: 0.35, bass: EIGHTHS, pulse: 4, sweep: true, tick: 4, tickType: 'hat', kick: [0, 1, 2, 3], duck: true, drone: true, glitch: 0.1, braam: true},
    sadness: {...SYNTH, pad: 1, bright: 0.3, bass: [0], bassType: 'round', pulse: 0, tick: 0, kick: [], tune: 'slow', tuneVoice: 'lead', drone: true, shimmer: true},
    surprise: {...SYNTH, pad: 0.8, bright: 0.5, bass: [0, 1.5, 2, 3.5], pulse: 4, pulseAmp: 0.8, tick: 2, kick: [], tune: 'high', glitch: 0.12},
    fear: {...SYNTH, pad: 0.6, bright: 0.2, bass: EIGHTHS, pedal: true, pulse: 4, pulseAmp: 0.6, sweep: true, tick: 1, kick: [0, 0.4], drone: true, shimmer: true, glitch: 0.04, braam: true},
    relief: {...SYNTH, pad: 1, bright: 0.65, bass: [0, 2], bassType: 'round', pulse: 2, tick: 2, tickType: 'hat', kick: [0, 2], duck: true, tune: 'normal', tuneVoice: 'lead', resolve: true},
    neutral: {...SYNTH, pad: 1, bright: 0.45, bass: [0], pulse: 2, tick: 0, kick: [], tune: false},
  },
};
const EMO = PALETTES[S.palette ?? 'glass'];
if (!EMO) throw new Error(`unknown palette ${S.palette}`);

// the video's motif: a call and an answer (rhythms in beats) and a contour in scale steps
const RHYTHMS = [
  [[0, 1], [1, 0.5], [1.5, 0.5], [2, 2]],
  [[0, 0.5], [0.5, 0.5], [1, 1], [2.5, 0.5], [3, 1]],
  [[0, 1.5], [1.5, 0.5], [2, 1], [3, 1]],
  [[0.5, 0.5], [1, 0.5], [1.5, 1.5], [3, 1]],
  [[0, 0.75], [0.75, 0.75], [1.5, 0.5], [2, 2]],
  [[0, 1], [1, 1], [2, 0.5], [2.5, 1.5]],
];
const MOTIF = {call: pick(RHYTHMS), answer: pick(RHYTHMS), steps: Array.from({length: 8}, () => pick([-2, -1, -1, 1, 1, 2, 0]))};

// the parts, each from the bar line nearest its start; chords change every `barsPerChord` bars
const per = S.barsPerChord ?? 2;
const totalBars = Math.floor((seconds - (S.fadeOut ?? 4)) / BAR);
const parts = S.sections.map((s, k) => ({...s, bar: k === 0 ? 0 : Math.max(1, Math.round(s.at / BAR)), style: EMO[s.emotion] ?? EMO.neutral}));
parts.forEach((p, k) => (p.end = k + 1 < parts.length ? parts[k + 1].bar : totalBars));
const chordAt = (p, b) => chord(p.chords[Math.floor((b - p.bar) / per) % p.chords.length]);

// the sidechain first: in a part that pumps, every kick dips the pads and the sequencer
for (const p of parts) {
  if (!p.style.duck) continue;
  for (let b = p.bar; b < p.end; b++)
    for (const beat of p.style.kick) {
      const i0 = Math.round((b * BAR + beat * BEAT) * RATE);
      for (let k = 0; k < 0.45 * RATE && i0 + k < n; k++) DUCK[i0 + k] = Math.min(DUCK[i0 + k], 1 - 0.6 * Math.exp((-k / RATE) * 8));
    }
}

let tuneIndex = 0;
for (const [k, p] of parts.entries()) {
  const st = p.style;
  const g = 0.55 + 0.45 * (p.energy ?? 0.5);
  const prevE = k ? parts[k - 1].energy ?? 0.5 : 0;
  const span = Math.max(1, p.end - p.bar);
  const duck = !!st.duck;
  // into a stronger part (or a part that hits): a swell over the bar before, then a thump or a BRAAM
  if (k && ((p.energy ?? 0.5) > prevE + 0.1 || st.braam)) {
    play((p.bar - 1) * BAR, BAR, riser(BAR, 0.18 * g), {rev: 0.4});
    if (!st.braam) play(p.bar * BAR, 2.5, impact(0.45 * g), {rev: 0.5});
  }
  if (st.braam) for (const b of new Set([p.bar, p.bar + Math.floor(span / 2)])) play(b * BAR, 4, braam(midi(36 + TONIC), 0.3 * g), {rev: 0.6});
  if (st.drone) play(p.bar * BAR, span * BAR + 2, drone(midi(36 + TONIC), span * BAR + 2, 0.16 * g), {rev: 0.3});
  if (st.shimmer) play(p.bar * BAR, span * BAR + 3, shimmer(midi(72 + TONIC), span * BAR + 3, 0.012 * g), {rev: 0.7, del: 0.2});
  for (let b = p.bar; b < p.end; b++) {
    const t0 = b * BAR;
    const c = chordAt(p, b);
    const prog = (b - p.bar) / span; // 0 at the start of the part, 1 at its end
    // pad: the chord held over its bars (overlapping a little so the changes melt)
    if ((b - p.bar) % per === 0) {
      const len = Math.min(per, p.end - b) * BAR + 1.6;
      const notes = c.iv.map((i) => 48 + c.root + i).map((m) => (m > 70 ? m - 12 : m));
      notes.forEach((m, j) => {
        if (st.padType === 'super') {
          play(t0, len, superPad(midi(m), len, 0.07 * st.pad * g, st.bright, [-14, -5, 0, 6, 13]), {pan: -0.7, rev: 0.45, duck});
          play(t0, len, superPad(midi(m), len, 0.07 * st.pad * g, st.bright, [-12, -4, 2, 7, 15]), {pan: 0.7, rev: 0.45, duck});
        } else play(t0, len, pad(midi(m), len, 0.11 * st.pad * g, st.bright), {pan: (j / Math.max(1, notes.length - 1)) * 1.2 - 0.6, rev: 0.45, duck});
      });
    }
    // bass (a pedal stays on the tonic while the chords move above it: suspense)
    const bassNote = 36 + (st.pedal ? TONIC : c.root);
    const bl = (st.bass.length > 2 ? 0.42 : 1.6) * BEAT;
    for (const beat of st.bass) {
      const accent = beat % 1 ? 0.75 : 1;
      if (st.bassType === 'pulse') play(t0 + beat * BEAT, bl, pulseBass(midi(bassNote), bl, 0.2 * accent * g), {rev: 0.05});
      else play(t0 + beat * BEAT, bl, bass(midi(bassNote), bl, 0.16 * accent * g), {rev: 0.05});
    }
    // the machine's pulse: chord tones up and down, ping-ponging in the delay; with `sweep`
    // the sequencer's filter opens and it grows louder across the part
    if (st.pulse) {
      const seqv = st.pulseType === 'seq';
      const tones = inRange(seqv ? 55 : 62, seqv ? 76 : 81, (pc) => c.pcs.includes(pc));
      const order = [...tones, ...tones.slice(1, -1).reverse()];
      const steps = 4 * st.pulse;
      const cut = (500 + 2600 * st.bright) * (st.sweep ? 0.35 + 1.3 * prog : 1);
      const grow = st.sweep ? 0.8 + 0.3 * prog : 1;
      for (let s = 0; s < steps; s++) {
        const m = order[(b * steps + s) % order.length];
        const amp = 0.09 * (st.pulseAmp ?? 1) * (s % st.pulse === 0 ? 1 : 0.7) * grow * g;
        const gen = seqv ? seqNote(midi(m), amp, cut) : pluck(midi(m), amp, st.pulse > 2 ? 14 : 9);
        play(t0 + (s * BEAT) / st.pulse, 0.5, gen, {pan: s % 2 ? 0.35 : -0.35, rev: 0.2, del: 0.25, duck});
      }
    }
    // ticks: a hi-hat, or a clock (tick high, tock low)
    if (st.tick)
      for (let s = 0; s < 4 * st.tick; s++) {
        const at = t0 + (s * BEAT) / st.tick;
        const strong = s % st.tick === 0;
        // (the clock's resonant filter rings ~16x: its clicks peaked at -1.3 dBFS before this level)
        if (st.tickType === 'clock') play(at, 0.07, clock(s % 2 ? 2300 : 3100, (strong ? 0.18 : 0.1) * g), {pan: 0.3, rev: 0.15});
        else play(at, 0.08, tick((strong ? 0.06 : 0.035) * g), {pan: 0.25, rev: 0.08});
      }
    // kick
    for (const beat of st.kick) play(t0 + beat * BEAT, 0.6, kick((beat % 1 ? 0.22 : 0.3) * g), {rev: 0.05});
    // glitches: digital blips, now and then, on the 16ths
    if (st.glitch)
      for (let s = 0; s < 16; s++)
        if ((noise() + 1) / 2 < st.glitch) {
          const len = 0.03 + 0.06 * ((noise() + 1) / 2);
          play(t0 + (s * BEAT) / 4, len, blip(900 + 3200 * ((noise() + 1) / 2), len, 0.04 * g), {pan: noise() * 0.8, rev: 0.25, del: 0.35});
        }
    // sparkles: a few high bell notes, here and there
    if (st.sparkle)
      for (let s = 0; s < 8; s++)
        if (rnd() < 0.14) {
          const m = pick(inRange(84, 96, (pc) => c.pcs.includes(pc)));
          play(t0 + (s * BEAT) / 2, 2.5, (st.sparkleVoice === 'fm' ? fmBell : bell)(midi(m), 0.035 * g), {pan: rnd() * 1.4 - 0.7, rev: 0.6, del: 0.3});
        }
  }
  // the tune: call (1 bar), answer (1 bar), then 2 bars of rest; 'slow' doubles every length
  if (st.tune) {
    const slow = st.tune === 'slow' ? 2 : 1;
    const lift = (st.tune === 'high' ? 12 : 0) + (st.tuneVoice === 'lead' ? -12 : 0);
    const phrase = 4 * slow;
    for (let b = p.bar + 1; b + 2 * slow <= p.end; b += phrase) {
      const flip = rnd() < 0.3 ? -1 : 1;
      let cur = null;
      let j = 0;
      for (const [half, rhythm] of [[0, MOTIF.call], [1, MOTIF.answer]]) {
        for (const [i, [beat, len]] of rhythm.entries()) {
          const at = (b + half * slow) * BAR + beat * BEAT * slow;
          const c = chordAt(p, Math.floor(at / BAR));
          const notes = inRange(69 + lift, 88 + lift, (pc) => SCALE.has(pc) || c.pcs.includes(pc));
          if (cur === null) cur = Math.max(0, notes.indexOf(nearest(76 + lift, c.pcs)));
          else cur = Math.max(0, Math.min(notes.length - 1, cur + flip * MOTIF.steps[j % MOTIF.steps.length]));
          j++;
          let m = notes[cur];
          const last = half === 1 && i === rhythm.length - 1;
          // strong beats sit on the chord; a passing note never rubs a chord tone; the last note
          // goes home (resolve) or hangs on the 9th or the 5th (the question stays open)
          const rubs = c.pcs.some((pc) => [1, 11].includes((((m - pc) % 12) + 12) % 12));
          if (last) m = nearest(m, st.resolve ? [c.root, c.pcs[1]] : [(c.root + 2) % 12, c.pcs[2] ?? c.root]);
          else if (beat % 2 === 0 || rubs) m = nearest(m, c.pcs);
          cur = notes.indexOf(m) >= 0 ? notes.indexOf(m) : cur;
          const noteLen = len * BEAT * slow;
          if (st.tuneVoice === 'lead') play(at, noteLen + 0.3, lead(midi(m), noteLen + 0.3, 0.06 * g), {pan: tuneIndex % 2 ? 0.15 : -0.15, rev: 0.4, del: 0.3});
          else play(at, noteLen + 2.5, (st.tuneVoice === 'fm' ? fmBell : bell)(midi(m), 0.12 * g), {pan: tuneIndex % 2 ? 0.15 : -0.15, rev: 0.45, del: 0.2});
        }
      }
      tuneIndex++;
    }
  }
}
// the end: the home chord rings out (pad and a low bell) while the fade closes
{
  const t0 = totalBars * BAR;
  const len = seconds - t0;
  const home = chord(S.lastChord ?? `${keyName}${mode === 'minor' ? 'm' : ''}`);
  const synth = EMO.neutral.padType === 'super';
  home.iv.forEach((i, j) => {
    const f = midi(48 + home.root + i);
    if (synth) play(t0, len, superPad(f, len, 0.06, 0.4, [-12, -4, 0, 5, 13]), {pan: j * 0.5 - 0.5, rev: 0.5});
    else play(t0, len, pad(f, len, 0.1, 0.45), {pan: j * 0.5 - 0.5, rev: 0.5});
  });
  play(t0, len, (synth ? fmBell : bell)(midi(72 + home.root), 0.1), {rev: 0.6, del: 0.25});
}

// ping-pong delay (a dotted eighth), darker at each repeat
{
  const d = Math.round(0.75 * BEAT * RATE);
  const bl = new Float32Array(d);
  const br = new Float32Array(d);
  let lpl = 0;
  let lpr = 0;
  for (let k = 0, i = 0; k < n; k++) {
    const yl = bl[i];
    const yr = br[i];
    lpl += 0.35 * (yr - lpl);
    lpr += 0.35 * (yl - lpr);
    bl[i] = DEL[k] + lpl * 0.4;
    br[i] = lpr * 0.4;
    L[k] += yl * 0.7;
    R[k] += yr * 0.7;
    REV[k] += (yl + yr) * 0.15;
    if (++i >= d) i = 0;
  }
}
// reverb (Freeverb: 8 damped combs, 4 allpasses, the right side a little longer)
for (const [outBuf, spread] of [[L, 0], [R, 23]]) {
  const combs = [1116, 1188, 1277, 1356, 1422, 1491, 1557, 1617].map((d) => ({buf: new Float32Array(d + spread), i: 0, store: 0}));
  const aps = [556, 441, 341, 225].map((d) => ({buf: new Float32Array(d + spread), i: 0}));
  for (let k = 0; k < n; k++) {
    const x = REV[k] * 0.015;
    let s = 0;
    for (const c of combs) {
      const y = c.buf[c.i];
      c.store = y * 0.65 + c.store * 0.35;
      c.buf[c.i] = x + c.store * 0.86;
      if (++c.i >= c.buf.length) c.i = 0;
      s += y;
    }
    for (const a of aps) {
      const b = a.buf[a.i];
      a.buf[a.i] = s + b * 0.5;
      if (++a.i >= a.buf.length) a.i = 0;
      s = b - s;
    }
    outBuf[k] += s * 2.2;
  }
}

// biquad filters (RBJ cookbook), run over a whole buffer
const biquad = (type, f0, q, dbGain = 0) => {
  const w = (TAU * f0) / RATE;
  const cs = Math.cos(w);
  const al = Math.sin(w) / (2 * q);
  const A = 10 ** (dbGain / 40);
  let b0, b1, b2, a0, a1, a2;
  if (type === 'hp') [b0, b1, b2, a0, a1, a2] = [(1 + cs) / 2, -(1 + cs), (1 + cs) / 2, 1 + al, -2 * cs, 1 - al];
  else {
    const s = 2 * Math.sqrt(A) * al; // high shelf
    [b0, b1, b2] = [A * (A + 1 + (A - 1) * cs + s), -2 * A * (A - 1 + (A + 1) * cs), A * (A + 1 + (A - 1) * cs - s)];
    [a0, a1, a2] = [A + 1 - (A - 1) * cs + s, 2 * (A - 1 - (A + 1) * cs), A + 1 - (A - 1) * cs - s];
  }
  return (x, y = x) => {
    let x1 = 0, x2 = 0, y1 = 0, y2 = 0;
    for (let k = 0; k < x.length; k++) {
      const v = (b0 * x[k] + b1 * x1 + b2 * x2 - a1 * y1 - a2 * y2) / a0;
      x2 = x1;
      x1 = x[k];
      y2 = y1;
      y1 = v;
      y[k] = v;
    }
    return y;
  };
};

// master: nothing under 40 Hz (rumble the voice and phones do not need), fades
const fadeOut = S.fadeOut ?? 4;
for (const ch of [L, R]) {
  biquad('hp', 40, 0.707)(ch);
  for (let k = 0; k < n; k++) ch[k] *= Math.min(1, k / RATE / 1.5, (seconds - k / RATE) / fadeOut);
}
// loudness as ITU BS.1770 measures it (K-weighting: a high shelf, then a high-pass; no gating,
// the music has no silence): set to the old bed's -23.5 LUFS, so volume={0.1} keeps the mix
let ms = 0;
for (const ch of [L, R]) {
  const k1 = biquad('shelf', 1681.97, 0.7072, 4)(ch, new Float32Array(n));
  const k2 = biquad('hp', 38.14, 0.5003)(k1);
  for (let k = 0; k < n; k++) ms += (k2[k] * k2[k]) / n;
}
const loud = -0.691 + 10 * Math.log10(ms);
let gain = 10 ** (((S.loudness ?? -23.5) - loud) / 20);
let peak = 0;
for (let k = 0; k < n; k++) peak = Math.max(peak, Math.abs(L[k]), Math.abs(R[k]));
gain = Math.min(gain, 0.89 / peak);
const buf = Buffer.alloc(44 + n * 4);
buf.write('RIFF', 0);
buf.writeUInt32LE(36 + n * 4, 4);
buf.write('WAVEfmt ', 8);
buf.writeUInt32LE(16, 16);
buf.writeUInt16LE(1, 20);
buf.writeUInt16LE(2, 22);
buf.writeUInt32LE(RATE, 24);
buf.writeUInt32LE(RATE * 4, 28);
buf.writeUInt16LE(4, 32);
buf.writeUInt16LE(16, 34);
buf.write('data', 36);
buf.writeUInt32LE(n * 4, 40);
for (let k = 0; k < n; k++) {
  buf.writeInt16LE(Math.round(Math.max(-1, Math.min(1, L[k] * gain)) * 32767), 44 + k * 4);
  buf.writeInt16LE(Math.round(Math.max(-1, Math.min(1, R[k] * gain)) * 32767), 46 + k * 4);
}
writeFileSync(out, buf);
console.log(`${out}  ${seconds} s, ${S.bpm} bpm, ${S.key}, ${parts.length} parts: ${parts.map((p) => `${p.emotion}@${(p.bar * BAR).toFixed(1)}s`).join(' ')}`);
