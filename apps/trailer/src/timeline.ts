/** The one clock of the trailer: scenes and music read the same bars, so every cut lands on a beat. */
export const FPS = 60
export const BEAT = 30 // 120 BPM
export const BAR = BEAT * 4

/** Start of each scene, in bars of two seconds. */
export const SCENES = {
  hook: 0,
  reveal: 4,
  create: 7,
  read: 13,
  ask: 16,
  quiz: 20,
  progress: 25,
  share: 29,
  connect: 32,
  own: 36,
  finale: 39,
  end: 45,
} as const
export type SceneName = Exclude<keyof typeof SCENES, 'end'>

export const DURATION = SCENES.end * BAR

/** The chapters of the corner plate: each one inks a ring when it ends. */
export const CHAPTERS = [
  { scene: 'create', label: 'Crea' },
  { scene: 'read', label: 'Lee' },
  { scene: 'ask', label: 'Pregunta' },
  { scene: 'quiz', label: 'Comprueba' },
  { scene: 'progress', label: 'Continúa' },
  { scene: 'share', label: 'Comparte' },
  { scene: 'connect', label: 'Conecta' },
  { scene: 'own', label: 'Hazlo tuyo' },
] as const satisfies ReadonlyArray<{ scene: SceneName; label: string }>

/** Frame inside a scene, from bars and beats. */
export const at = (bar: number, beat = 0) => bar * BAR + beat * BEAT

/** Moments with a sound, in frames from the start of their scene. */
export const CUES = {
  hook: { count: at(0), drop: at(2), punch: at(3) },
  create: { type: [at(0, 2), at(1, 3)], generate: at(2), rows: at(2, 1), publish: at(5) },
  read: { open: at(0, 3), select: at(2, 2) },
  ask: { send: at(0, 2), stream: [at(1), at(3)] },
  quiz: { wrong: at(1, 2), retry: at(2, 2), right: at(3), score: at(3, 2) },
  progress: { ring: at(0, 2), rhythm: at(2) },
  share: { members: at(1) },
  connect: { type: [at(0, 1), at(1, 1)], tools: at(1, 2), answer: at(2, 1) },
  own: { words: [at(0), at(0, 2), at(1), at(1, 2), at(2)] },
  finale: { complete: at(1), logo: at(3) },
} as const
