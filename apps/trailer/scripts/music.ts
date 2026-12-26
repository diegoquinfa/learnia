/** Synthesizes the soundtrack from the timeline, so cuts and sounds cannot drift apart. No samples, no licenses. */
import { mkdirSync, writeFileSync } from 'node:fs'
import { BAR, BEAT, CUES, DURATION, FPS, SCENES, type SceneName } from '../src/timeline.ts'

const RATE = 48_000
const LENGTH = Math.ceil((DURATION / FPS) * RATE)
const TAU = Math.PI * 2

type Bus = [Float32Array, Float32Array]
const bus = (): Bus => [new Float32Array(LENGTH), new Float32Array(LENGTH)]
const music = bus() // ducked by the kick
const drums = bus()
const wet = bus() // reverb send

let seed = 7
const noise = () => {
  seed = (Math.imul(seed, 1664525) + 1013904223) | 0
  return seed / 2 ** 31
}
const hz = (midi: number) => 440 * 2 ** ((midi - 69) / 12)
const seconds = (frame: number) => frame / FPS
const cue = (scene: SceneName, frame: number) => seconds(SCENES[scene] * BAR + frame)
const beatTime = (bar: number, beat = 0) => seconds(bar * BAR + beat * BEAT)

/** Mixes `voice(t, i)` into a bus from `start`, with pan (-1..1) and a reverb send. */
function play(
  out: Bus,
  start: number,
  length: number,
  gain: number,
  voice: (t: number) => number,
  { pan = 0, send = 0 } = {},
) {
  const first = Math.round(start * RATE)
  const count = Math.round(length * RATE)
  const left = Math.cos(((pan + 1) * Math.PI) / 4) * gain
  const right = Math.sin(((pan + 1) * Math.PI) / 4) * gain
  for (let i = Math.max(0, -first); i < count && first + i < LENGTH; i++) {
    const sample = voice(i / RATE)
    out[0][first + i]! += sample * left
    out[1][first + i]! += sample * right
    if (send) {
      wet[0][first + i]! += sample * left * send
      wet[1][first + i]! += sample * right * send
    }
  }
}

/** One-pole low-pass, enough for these timbres. */
const lowpass = () => {
  let y = 0
  return (x: number, cutoff: number) => (y += (1 - Math.exp((-TAU * cutoff) / RATE)) * (x - y))
}
const saw = (phase: number) => 2 * (phase - Math.floor(phase + 0.5))
const fade = (t: number, length: number, attack: number, release: number) =>
  Math.min(1, t / attack, Math.max(0, (length - t) / release))

const kicks: number[] = []
function kick(time: number, gain = 0.95) {
  kicks.push(time)
  play(drums, time, 0.42, gain, (t) => {
    const phase = 46 * t + (120 / 26) * (1 - Math.exp(-26 * t))
    return Math.sin(TAU * phase) * Math.exp(-7.5 * t) + noise() * 0.25 * Math.exp(-400 * t)
  })
}
function clap(time: number, gain = 0.34) {
  const lp = lowpass()
  let last = 0
  play(
    drums,
    time,
    0.3,
    gain,
    (t) => {
      const raw = noise()
      const high = raw - lp(raw, 1100)
      last = high
      const bursts = t < 0.03 ? Math.exp(-160 * (t % 0.01)) : Math.exp(-17 * (t - 0.03))
      return last * bursts
    },
    { send: 0.35 },
  )
}
function hat(time: number, gain: number, pan: number, decay = 60) {
  const lp = lowpass()
  play(
    drums,
    time,
    0.16,
    gain,
    (t) => {
      const raw = noise()
      return (raw - lp(raw, 7000)) * Math.exp(-decay * t)
    },
    { pan },
  )
}
function pluck(time: number, midi: number, gain: number, pan = 0, send = 0.45) {
  const lp = lowpass()
  const f = hz(midi)
  play(
    music,
    time,
    0.7,
    gain,
    (t) => {
      const tone = saw(f * t) * 0.5 + saw(f * 1.004 * t) * 0.35 + Math.sin(TAU * f * 2 * t) * 0.2
      return lp(tone, 500 + 5200 * Math.exp(-11 * t)) * Math.exp(-6 * t) * Math.min(1, t * 400)
    },
    { pan, send },
  )
}
function bell(time: number, midi: number, gain: number, pan = 0) {
  const f = hz(midi)
  play(
    drums,
    time,
    1.6,
    gain,
    (t) =>
      (Math.sin(TAU * f * t + 1.6 * Math.exp(-7 * t) * Math.sin(TAU * f * 3.5 * t)) +
        0.35 * Math.sin(TAU * f * 2 * t)) *
      Math.exp(-4.2 * t) *
      Math.min(1, t * 600),
    { pan, send: 0.6 },
  )
}
function pad(time: number, length: number, chord: readonly number[], gain: number, bright: number) {
  chord.forEach((midi, voice) => {
    for (const side of [-1, 1]) {
      const lp = lowpass()
      const mud = lowpass()
      const f = hz(midi) * (1 + side * 0.0028)
      const offset = voice * 0.37 + (side > 0 ? 0.5 : 0)
      play(
        music,
        time,
        length + 0.5,
        gain / chord.length,
        (t) => {
          const tone = lp(
            saw(f * t + offset),
            bright * (1 + 0.35 * Math.sin(TAU * 0.13 * t + voice)),
          )
          return (tone - mud(tone, Math.min(220, bright / 3))) * fade(t, length + 0.5, 0.35, 0.6)
        },
        { pan: side * 0.75, send: 0.35 },
      )
    }
  })
}
function bass(time: number, length: number, midi: number, gain: number) {
  const lp = lowpass()
  const f = hz(midi)
  play(music, time, length, gain, (t) => {
    const tone = Math.sin(TAU * f * t) * 0.8 + lp(saw(f * t), 420) * 0.5
    return tone * fade(t, length, 0.006, 0.05)
  })
}
/** A boom with a falling sub and a dark tail. */
function impact(time: number, gain = 0.9) {
  const lp = lowpass()
  play(
    drums,
    time,
    2.6,
    gain,
    (t) =>
      Math.sin(TAU * (32 * t + 5 * (1 - Math.exp(-9 * t)))) * Math.exp(-1.9 * t) * 0.9 +
      lp(noise(), 300 + 5000 * Math.exp(-9 * t)) * Math.exp(-3.4 * t) * 0.8,
    { send: 0.5 },
  )
}
function riser(end: number, length: number, gain = 0.26) {
  const lp = lowpass()
  const body = lowpass()
  play(
    drums,
    end - length,
    length,
    gain,
    (t) => {
      const p = t / length
      const raw = noise()
      const air = lp(raw, 400 + 9000 * p * p) - body(raw, 200 + 1800 * p)
      return (air * 1.5 + 0.25 * saw(110 * t * (1 + p))) * p * p * p
    },
    { send: 0.4 },
  )
}
function whoosh(time: number, gain = 0.2) {
  const lp = lowpass()
  const body = lowpass()
  play(
    drums,
    time - 0.28,
    0.7,
    gain,
    (t) => {
      const shape = Math.exp(-(((t - 0.28) / 0.13) ** 2))
      const raw = noise()
      return (lp(raw, 600 + 5000 * shape) - body(raw, 350)) * shape * 1.6
    },
    { send: 0.3 },
  )
}
function click(time: number, gain = 0.16, pan = 0) {
  play(
    drums,
    time,
    0.05,
    gain,
    (t) => (Math.sin(TAU * 1900 * t) * 0.5 + noise() * 0.6) * Math.exp(-170 * t),
    { pan, send: 0.08 },
  )
}
const typing = (from: number, to: number) => {
  for (let time = from; time < to; time += 0.052 + 0.03 * Math.abs(noise())) {
    click(time, 0.05 + 0.05 * Math.abs(noise()), noise() * 0.3)
  }
}

// D minor, opening to F major once Learnia arrives.
const CHORDS = {
  Dm: { bass: 38, notes: [62, 65, 69, 72, 76] },
  Bb: { bass: 34, notes: [62, 65, 69, 70, 74] },
  F: { bass: 41, notes: [60, 65, 69, 72, 76] },
  C: { bass: 36, notes: [60, 64, 67, 71, 74] },
  Gm: { bass: 43, notes: [62, 65, 67, 70, 74] },
} as const
type Chord = keyof typeof CHORDS
const LOOP: Chord[] = ['F', 'C', 'Dm', 'Bb']
const ARP = [0, 2, 4, 1, 3, 4, 2, 3, 0, 3, 4, 2, 1, 4, 3, 2]

/** How much of the band plays in each bar: 0 pads, 1 pulse, 2 groove, 3 everything. */
const energy = (bar: number) => {
  if (bar < SCENES.reveal) return 0
  if (bar < SCENES.create) return 3
  if (bar < SCENES.create + 2) return 1
  if (bar < SCENES.read) return 2
  if (bar < SCENES.ask) return 1
  if (bar < SCENES.quiz) return 2
  if (bar < SCENES.quiz + 3) return 1
  if (bar < SCENES.connect) return 3
  if (bar < SCENES.own - 1) return 2
  if (bar < SCENES.finale) return 3
  return 0
}

// The hook: a ticking counter over a drone, then silence.
pad(0, beatTime(2) - 0.35, [38, 50, 57], 0.5, 260)
for (let step = 0; step < 32; step++) {
  const time = beatTime(0, step / 4)
  const p = step / 31
  click(time, 0.08 + 0.12 * p, step % 2 ? 0.4 : -0.4)
  if (step % 4 === 0)
    play(drums, time, 0.3, 0.3 + 0.4 * p, (t) => Math.sin(TAU * 52 * t) * Math.exp(-12 * t))
  if (step >= 12) pluck(time, [62, 65, 69, 74][step % 4]! + (step >= 24 ? 12 : 0), 0.05 + 0.1 * p)
}
riser(beatTime(2), 2.6, 0.34)
impact(cue('hook', CUES.hook.drop), 0.95)
bell(cue('hook', CUES.hook.drop) + 0.12, 81, 0.1)
impact(cue('hook', CUES.hook.punch), 0.45)
riser(beatTime(SCENES.reveal), 1.4, 0.42)

for (let bar = SCENES.reveal; bar < SCENES.finale; bar++) {
  const level = energy(bar)
  const chord = CHORDS[LOOP[(bar - SCENES.reveal) % 4]!]
  const start = beatTime(bar)
  pad(start, 2, chord.notes, level >= 3 ? 0.46 : 0.34, level >= 3 ? 2300 : 1100 + level * 300)

  for (let beat = 0; beat < 4; beat++) {
    const time = beatTime(bar, beat)
    if (level >= 2 || (level === 1 && beat === 0)) kick(time, level === 1 ? 0.7 : 0.92)
    if (level >= 2 && beat % 2 === 1) clap(time, level >= 3 ? 0.36 : 0.24)
    if (level >= 1) hat(time + 0.25, level >= 3 ? 0.2 : 0.12, 0.25, 32)
  }
  for (let step = 0; step < 16; step++) {
    const time = beatTime(bar, step / 4)
    const degree = ARP[step]!
    if (level >= 1 && (level >= 2 || step % 2 === 0)) {
      const octave = level >= 3 && step % 8 > 4 ? 12 : 0
      pluck(time, chord.notes[degree]! + octave, level >= 3 ? 0.17 : 0.13, step % 2 ? 0.55 : -0.55)
    }
    if (level >= 2) hat(time, step % 4 === 2 ? 0.05 : 0.08, step % 2 ? -0.5 : 0.5, 95)
    if (level >= 2 && step % 4 !== 0) bass(time, 0.115, chord.bass, level >= 3 ? 0.3 : 0.24)
  }
  if (level === 1) bass(start, 1.9, chord.bass, 0.13)
}

// Every scene change breathes in; the big ones land.
for (const scene of [
  'create',
  'read',
  'ask',
  'quiz',
  'progress',
  'share',
  'connect',
  'own',
] as const) {
  whoosh(beatTime(SCENES[scene]), 0.24)
  bell(beatTime(SCENES[scene]), 77, 0.05, 0.6)
}
impact(beatTime(SCENES.reveal), 1)
impact(beatTime(SCENES.progress), 0.6)
riser(beatTime(SCENES.progress), 2, 0.3)
riser(beatTime(SCENES.own), 1.8, 0.24)

typing(cue('create', CUES.create.type[0]), cue('create', CUES.create.type[1]))
click(cue('create', CUES.create.generate), 0.3)
for (let row = 0; row < 12; row++) {
  bell(
    cue('create', CUES.create.rows + row * 15),
    [65, 67, 69, 72, 74, 77][row % 6]! + (row > 5 ? 12 : 0),
    0.055,
    row % 2 ? 0.4 : -0.4,
  )
}
click(cue('create', CUES.create.publish), 0.32)
for (const [i, note] of [72, 77, 81].entries())
  bell(cue('create', CUES.create.publish) + 0.08 + i * 0.07, note, 0.11)

click(cue('read', CUES.read.open), 0.3)
click(cue('read', CUES.read.select), 0.18)
click(cue('ask', CUES.ask.send), 0.3)
typing(cue('ask', CUES.ask.stream[0]), cue('ask', CUES.ask.stream[1]) - 0.4)

click(cue('quiz', CUES.quiz.wrong), 0.3)
for (const [i, note] of [57, 53].entries())
  bell(cue('quiz', CUES.quiz.wrong) + 0.05 + i * 0.13, note, 0.16)
click(cue('quiz', CUES.quiz.right), 0.3)
for (const [i, note] of [77, 81, 84].entries())
  bell(cue('quiz', CUES.quiz.right) + 0.05 + i * 0.08, note, 0.12)
for (let i = 0; i < 5; i++)
  bell(cue('quiz', CUES.quiz.score) + i * 0.1, 72 + [0, 2, 4, 7, 12][i]!, 0.07)

bell(cue('progress', CUES.progress.ring), 84, 0.13)
for (let i = 0; i < 4; i++)
  bell(cue('share', CUES.share.members + i * 15), 74 + i * 3, 0.06, i / 2 - 0.75)
typing(cue('connect', CUES.connect.type[0]), cue('connect', CUES.connect.type[1]))
for (let i = 0; i < 3; i++) click(cue('connect', CUES.connect.tools + i * 15), 0.22, i / 2 - 0.5)
bell(cue('connect', CUES.connect.answer), 81, 0.1)
for (const frame of CUES.own.words) impact(cue('own', frame), 0.34)

// The finale lets go: the last ring closes, the chord opens and rings out.
const last = SCENES.finale
impact(beatTime(last), 0.8)
pad(beatTime(last), 2, CHORDS.Bb.notes, 0.5, 1200)
pad(beatTime(last + 1), 2, CHORDS.C.notes, 0.55, 1600)
pad(beatTime(last + 2), 2, CHORDS.Dm.notes, 0.55, 1600)
pad(beatTime(last + 3), 5, CHORDS.F.notes, 0.7, 2300)
for (let bar = 0; bar < 3; bar++) {
  const chord = CHORDS[(['Bb', 'C', 'Dm'] as const)[bar]!]
  bass(beatTime(last + bar), 1.9, chord.bass, 0.14)
  for (let step = 0; step < 8; step++)
    pluck(beatTime(last + bar, step / 2), chord.notes[ARP[step]!]!, 0.12, step % 2 ? 0.5 : -0.5)
}
for (const [i, note] of [77, 81, 84, 89].entries())
  bell(cue('finale', CUES.finale.complete) + i * 0.09, note, 0.13)
riser(cue('finale', CUES.finale.logo), 1.8, 0.3)
impact(cue('finale', CUES.finale.logo), 1)
bass(cue('finale', CUES.finale.logo), 4.6, CHORDS.F.bass - 12, 0.22)
for (const [i, note] of [65, 72, 76, 81, 84].entries())
  bell(cue('finale', CUES.finale.logo) + 0.1 + i * 0.12, note, 0.1, i / 2 - 1)

/** Four damped combs per side into two all-passes: a plain Schroeder room. */
function reverb(input: Float32Array, spread: number) {
  const out = new Float32Array(LENGTH)
  for (const size of [1687, 1931, 2053, 2251]) {
    const line = new Float32Array(size + spread)
    let damped = 0
    for (let i = 0, at = 0; i < LENGTH; i++, at = (at + 1) % line.length) {
      const echo = line[at]!
      damped += 0.55 * (echo - damped)
      line[at] = input[i]! + damped * 0.84
      out[i]! += echo * 0.25
    }
  }
  for (const size of [241, 83]) {
    const line = new Float32Array(size + spread)
    for (let i = 0, at = 0; i < LENGTH; i++, at = (at + 1) % line.length) {
      const echo = line[at]!
      line[at] = out[i]! + echo * 0.5
      out[i] = echo - line[at]! * 0.5
    }
  }
  return out
}

const duck = new Float32Array(LENGTH).fill(1)
for (const time of kicks) {
  const first = Math.round(time * RATE)
  for (let i = 0; i < 0.3 * RATE && first + i < LENGTH; i++) {
    duck[first + i] = Math.min(duck[first + i]!, 0.35 + 0.65 * (i / (0.3 * RATE)) ** 0.7)
  }
}

const mix = [0, 1].map((side) => {
  const room = reverb(wet[side]!, side * 23)
  return Float32Array.from(
    room,
    (echo, i) => (music[side]![i]! + echo * 0.55) * duck[i]! + drums[side]![i]!,
  )
})
// The breath before the reveal and the ending must be truly quiet.
const master = (i: number) => Math.min(1, (LENGTH - i) / (1.6 * RATE))
const pcm = Buffer.alloc(44 + LENGTH * 4)
let peak = 0
for (let i = 0; i < LENGTH; i++) {
  mix.forEach((channel, side) => {
    // Soft clip: glue and a safe ceiling in one step.
    const sample = Math.tanh(channel[i]! * 1.05) * 0.93 * master(i)
    if (!Number.isFinite(sample)) throw new Error(`Broken sample at ${i / RATE}s`)
    peak = Math.max(peak, Math.abs(sample))
    pcm.writeInt16LE(Math.round(sample * 32767), 44 + i * 4 + side * 2)
  })
}
pcm.write('RIFF', 0)
pcm.writeUInt32LE(36 + LENGTH * 4, 4)
pcm.write('WAVEfmt ', 8)
pcm.writeUInt32LE(16, 16)
pcm.writeUInt16LE(1, 20)
pcm.writeUInt16LE(2, 22)
pcm.writeUInt32LE(RATE, 24)
pcm.writeUInt32LE(RATE * 4, 28)
pcm.writeUInt16LE(4, 32)
pcm.writeUInt16LE(16, 34)
pcm.write('data', 36)
pcm.writeUInt32LE(LENGTH * 4, 40)
const target = new URL('../public/music.wav', import.meta.url)
mkdirSync(new URL('.', target), { recursive: true })
writeFileSync(target, pcm)
console.log(`music.wav: ${(LENGTH / RATE).toFixed(1)}s, peak ${peak.toFixed(2)}`)
