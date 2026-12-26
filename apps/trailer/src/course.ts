import type { CoverColor } from './kit'

/** The sample course every scene shares. The seed is its id in the captured instance, so both draw the same relief. */
export const COURSE = {
  seed: '97aa682f-9fc9-465c-95e4-867fc6fa4ffc',
  title: 'Fotografía nocturna',
  cover: 'ocean' as CoverColor,
}

export const MODULES = [
  {
    title: 'Ver en la oscuridad',
    lessons: ['La luz que no ves', 'Tu cámara de noche', 'Enfocar a oscuras', 'Trípode y disparo'],
  },
  {
    title: 'El cielo',
    lessons: [
      'Encontrar la Vía Láctea',
      'La regla de 500',
      'Cuando las estrellas giran',
      'La luna, aliada o rival',
    ],
  },
  {
    title: 'Tu primera noche',
    lessons: ['Planear la salida', 'Componer a oscuras', 'Revelar sin exagerar', 'Tu serie final'],
  },
]
export const LESSONS = MODULES.flatMap((module) => module.lessons)

const COVERS: CoverColor[] = ['ocean', 'signal', 'clay', 'moss', 'sand', 'ink']

/** 48 saved courses: one finished, the rest barely started. */
export const WALL = Array.from({ length: 48 }, (_, index) => ({
  seed: `curso-${index * 7 + 3}`,
  cover: COVERS[(index * 5 + Math.floor(index / 8) * 2) % COVERS.length]!,
  lessons: 8 + ((index * 5) % 7),
  done: 1 + ((index * 3) % 3),
}))
export const FINISHED = 19
