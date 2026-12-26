import { AbsoluteFill, Easing, useCurrentFrame } from 'remotion'
import { SparklesIcon } from 'lucide-react'
import { AppButton, AppShot, Cursor, headline, keys, mix, ramp, Surface, Words } from '../kit'
import { at, CUES, SCENES } from '../timeline'

const ASK = at(SCENES.ask - SCENES.read)
const { open: enter, select } = CUES.read
const send = ASK + CUES.ask.send
const stream = CUES.ask.stream.map((frame) => ASK + frame) as [number, number]

const BEFORE =
  'La Tierra gira y tu cámara no. Si abres el obturador demasiado, cada estrella deja de ser un punto y se vuelve una línea.'
const QUOTE = 'Divide 500 entre la distancia focal de tu lente:'
const AFTER = 'el resultado son los segundos que puedes exponer antes de que el cielo se mueva.'
const ANSWER = [
  'Con un lente de 20 mm:',
  '500 ÷ 20 = 25 segundos.',
  'Hasta ahí, cada estrella es un punto. Más allá, empieza a dibujar una línea.',
]

/** Reading and asking are one shot: the text makes room for the tutor. */
export function Lesson() {
  const frame = useCurrentFrame()
  const open = ramp(frame, send, 60, Easing.bezier(0.7, 0, 0.15, 1))
  const zoom = keys(frame, [enter, at(2, 1), send, send + 60], [1.14, 1, 1, 0.94])
  const dive = ramp(frame, enter - 4, 34, Easing.in(Easing.cubic))
  return (
    <AbsoluteFill>
      {dive < 1 ? (
        <AppShot
          name="course"
          scale={mix(1, 1.05, ramp(frame, 0, enter, Easing.linear)) + dive * 2.4}
          origin={[0.6, 0.857]}
          tilt={[4 * (1 - dive), mix(-5, 0, ramp(frame, 0, enter))]}
          opacity={1 - ramp(frame, enter + 14, 14)}
        />
      ) : null}
      <AbsoluteFill style={{ opacity: ramp(frame, enter + 14, 16) }}>
        <AbsoluteFill
          style={{ transform: `scale(${zoom})`, transformOrigin: `${mix(50, 0, open)}% 55%` }}
        >
          <Surface
            width={1240}
            height={760}
            zoom={2}
            tilt={[mix(9, 0, ramp(frame, enter, 130)), open * 5]}
            style={{ left: mix(340, 80, open), top: 300 }}
          >
            <Reader frame={frame} />
          </Surface>
        </AbsoluteFill>
        <div style={{ position: 'absolute', left: mix(340, 110, open), top: 128 }}>
          <Words text="Lee sin ruido." start={enter + 16} out={ASK - 16} style={headline} />
        </div>
        <div style={{ position: 'absolute', left: 110, top: 128 }}>
          {frame > ASK - 6 ? (
            <Words text="Pregunta justo donde te trabas." start={ASK + 4} style={headline} />
          ) : null}
        </div>
        <Surface
          width={700}
          height={760}
          zoom={1.85}
          tilt={[0, mix(-26, -5, open)]}
          className="bg-raised"
          style={{ left: mix(1960, 1130, open), top: 280, opacity: open }}
        >
          <Tutor frame={frame} />
        </Surface>
      </AbsoluteFill>
      <Cursor
        clicks={[enter, send]}
        path={[
          [0, 1640, 180],
          [enter - 6, 1230, 905],
          [enter + 20, 1230, 905],
          [at(1, 2), 1500, 960],
          [select - 30, 470, 760],
          [select + 14, 1390, 760],
          [send - 34, 1390, 760],
          [send - 6, 700, 668],
          [send + 30, 700, 668],
          [send + 80, 1500, 1120],
        ]}
      />
    </AbsoluteFill>
  )
}

function Reader({ frame }: { frame: number }) {
  // The eye goes through the text, word by word.
  const read = keys(frame, [enter + 30, at(2, 1)], [0, 60], Easing.linear)
  const picked = ramp(frame, select - 28, 42, Easing.inOut(Easing.quad))
  const words = (text: string, offset: number) =>
    text.split(' ').map((word, index) => (
      // Fixed copy: words never reorder.
      // oxlint-disable-next-line react/no-array-index-key
      <span key={index} style={{ opacity: mix(0.28, 1, ramp(read, offset + index, 3)) }}>
        {word}{' '}
      </span>
    ))
  const quote = QUOTE.length * picked
  return (
    <div className="px-10 pt-8">
      <div className="label-mono pb-6 text-muted-foreground">
        Fotografía nocturna <span className="text-faint">/</span> El cielo{' '}
        <span className="text-faint">/</span> <span className="text-signal">Lección 6 / 12</span>
      </div>
      <h1 className="pb-5 text-4xl font-medium" style={{ letterSpacing: '-0.035em' }}>
        La regla de 500
      </h1>
      <p className="pb-4 text-lg leading-relaxed">{words(BEFORE, 0)}</p>
      <div className="relative text-lg leading-relaxed">
        <span className="relative">
          {picked > 0 ? (
            <>
              <span className="bg-ink text-canvas">{QUOTE.slice(0, quote)}</span>
              {QUOTE.slice(quote)}{' '}
            </>
          ) : (
            words(QUOTE, 24)
          )}
        </span>
        {words(AFTER, 34)}
        <div
          className="absolute -top-13 left-0 flex items-center gap-1 border border-line-strong bg-raised p-1 text-sm font-medium text-soft"
          style={{
            opacity: ramp(frame, select + 12, 14),
            transform: `translateY(${(1 - ramp(frame, select + 12, 24)) * 10}px)`,
          }}
        >
          <span className="px-3 py-1.5">Explicar</span>
          <span
            className="px-3 py-1.5"
            style={{
              background: frame > send - 14 ? 'var(--color-surface)' : undefined,
              color: frame > send - 14 ? 'var(--color-ink)' : undefined,
            }}
          >
            Ejemplo
          </span>
          <span className="px-3 py-1.5">Preguntar</span>
          <span className="px-3 py-1.5">Nota</span>
        </div>
      </div>
    </div>
  )
}

function Tutor({ frame }: { frame: number }) {
  const total = ANSWER.join('').length
  let left = Math.floor(keys(frame, stream, [0, total], Easing.linear))
  return (
    <div className="flex h-full flex-col gap-5 p-6">
      <div className="flex items-center gap-2 text-lg font-medium">
        <SparklesIcon size={18} className="text-signal" /> Tutor de IA
      </div>
      <div className="border-l border-signal pl-4 text-sm text-soft">
        <span className="label-mono block pb-1 text-muted-foreground">Fragmento usado</span>
        {QUOTE.slice(0, -1)}
      </div>
      <div className="flex-1 text-lg leading-snug">
        {ANSWER.map((line, index) => {
          const shown = Math.max(0, Math.min(line.length, left))
          left -= line.length
          return (
            <p
              key={line}
              className={
                index === 1 ? 'pb-3 text-2xl font-medium tracking-tight' : 'pb-3 text-soft'
              }
            >
              {line.slice(0, shown)}
              {shown > 0 && shown < line.length ? <span className="text-signal">▍</span> : null}
            </p>
          )
        })}
        <span
          className="label-mono inline-block border border-line-strong px-3 py-2 text-soft"
          style={{ opacity: ramp(frame, stream[1] + 6, 18) }}
        >
          Guardar en notas
        </span>
      </div>
      <div className="flex items-center justify-between border border-line-strong py-2 pr-2 pl-4 text-sm text-muted-foreground">
        Pregunta sobre esta lección… <AppButton className="!h-8 !px-3">→</AppButton>
      </div>
    </div>
  )
}
