import { AbsoluteFill, Easing, useCurrentFrame } from 'remotion'
import { SparklesIcon } from 'lucide-react'
import { COURSE, MODULES } from '../course'
import {
  AppButton,
  COVER_PALETTE,
  Cursor,
  headline,
  keys,
  mix,
  ramp,
  Rings,
  Surface,
  Typed,
  Words,
} from '../kit'
import { at, CUES } from '../timeline'

const { type, generate, rows, publish } = CUES.create
const BRIEF =
  'Fotografía nocturna para alguien que nunca ha usado el modo manual. Que termine con su primera foto de la Vía Láctea.'

export function Create() {
  const frame = useCurrentFrame()
  const built = ramp(frame, generate + 6, 50, Easing.bezier(0.7, 0, 0.15, 1))
  const lessons = Math.max(0, (frame - rows) / 15 + 0.2)
  const lift = ramp(frame, publish, 60)
  return (
    <AbsoluteFill>
      {/* 1. The brief */}
      {built < 1 ? (
        <AbsoluteFill style={{ opacity: 1 - built, transform: `translateY(${-built * 160}px)` }}>
          <Words
            text="Di qué quieres aprender."
            start={6}
            style={{ ...headline, position: 'absolute', left: 260, top: 230 }}
          />
          <Surface
            width={1400}
            height={420}
            zoom={2}
            className="bg-raised"
            style={{ left: 260, top: 420, opacity: ramp(frame, 18, 26) }}
          >
            <div className="flex h-full flex-col gap-3 p-6">
              <span className="label-mono text-muted-foreground">¿Qué debe enseñar el curso?</span>
              <p className="flex-1 border border-line-strong bg-surface p-4 text-lg leading-snug">
                <Typed text={BRIEF} from={type[0]} to={type[1]} />
              </p>
              <div>
                <AppButton press={generate}>
                  <SparklesIcon size={16} /> Crear borrador del esquema
                </AppButton>
              </div>
            </div>
          </Surface>
        </AbsoluteFill>
      ) : null}
      {/* 2. The outline, one ring per lesson */}
      {built > 0 ? (
        <AbsoluteFill
          style={{
            opacity: built,
            transform: `translateY(${(1 - built) * 220}px) scale(${1 + ramp(frame, rows, 420, Easing.linear) * 0.025})`,
          }}
        >
          <div style={{ position: 'absolute', left: 110, top: 128 }}>
            <Words text="La IA escribe." start={rows + 40} style={headline} />
            <Words text="Tú decides." start={rows + 78} className="text-signal" style={headline} />
          </div>
          <div
            style={{
              position: 'absolute',
              left: 110,
              top: 400,
              width: 640,
              height: 600,
              background: COVER_PALETTE[COURSE.cover],
              overflow: 'hidden',
            }}
          >
            <Rings
              seed={COURSE.seed}
              count={12}
              shown={lessons}
              done={0}
              todo={0.75}
              stroke={2.5}
              turn={30 + lift * 40}
              style={{ position: 'absolute', left: 100, top: 25, width: 440, height: 440 }}
            />
            <div
              style={{
                position: 'absolute',
                left: 36,
                bottom: 30,
                right: 36,
                fontSize: 38,
                fontWeight: 500,
                letterSpacing: '-0.025em',
              }}
            >
              {COURSE.title}
              <span
                className="label-hud text-soft tabular-nums"
                style={{ float: 'right', letterSpacing: '0.1em', marginTop: 14 }}
              >
                {Math.min(12, Math.floor(lessons))}{' '}
                {Math.floor(lessons) === 1 ? 'lección' : 'lecciones'}
              </span>
            </div>
          </div>
          <Surface
            width={1000}
            height={924}
            zoom={1.46}
            tilt={[0, mix(-9, -4, ramp(frame, rows, 300))]}
            style={{ left: 810, top: 100 }}
          >
            <Path frame={frame} lessons={lessons} />
          </Surface>
        </AbsoluteFill>
      ) : null}
      <Cursor
        clicks={[generate, publish]}
        path={[
          [at(1, 2), 1500, 960],
          [generate - 6, 560, 775],
          [generate + 30, 560, 775],
          [at(4), 1500, 1130],
          [publish - 8, 1640, 180],
        ]}
      />
    </AbsoluteFill>
  )
}

function Path({ frame, lessons }: { frame: number; lessons: number }) {
  // The writer goes down the list after the outline exists.
  const written = keys(frame, [at(3, 3), at(4, 3)], [0, 12.9], Easing.linear)
  const published = ramp(frame, publish, 24)
  let number = -1
  return (
    <div className="flex h-full flex-col p-6">
      <div className="flex items-center justify-between pb-3">
        <span className="type-heading-sm">Contenido</span>
        <span className="relative">
          <span style={{ opacity: ramp(frame, at(4, 3), 14) * (1 - published) }}>
            <AppButton press={publish} className="!h-9">
              Publicar 12 borradores
            </AppButton>
          </span>
          <span
            className="label-mono absolute top-2.5 right-0 whitespace-nowrap text-correct"
            style={{ opacity: published }}
          >
            ✓ Publicado
          </span>
        </span>
      </div>
      {MODULES.map((module, index) => (
        <div key={module.title}>
          <div
            className="flex items-baseline gap-4 pt-2 pb-1 text-base font-medium"
            style={{ opacity: Math.min(1, Math.max(0, lessons - index * 4 + 0.6)) }}
          >
            <span className="label-mono w-6 text-center text-signal">0{index + 1}</span>
            {module.title}
          </div>
          {module.lessons.map((title, position) => {
            number += 1
            const born = ramp(lessons, number, 1.3)
            const state =
              written >= number + 1
                ? 'ready'
                : written >= number && written > 0
                  ? 'writing'
                  : 'queued'
            return (
              <div
                key={title}
                className="flex h-9 items-center gap-4 text-sm"
                style={{
                  opacity: born,
                  transform: `translateX(${(1 - born) * 40}px)`,
                  background: state === 'writing' ? 'var(--color-surface)' : undefined,
                }}
              >
                <span className="relative flex h-full w-6 items-center justify-center">
                  <span className="absolute inset-y-0 left-1/2 w-px -translate-x-1/2 bg-line-strong" />
                  <span
                    className="relative size-2.5 rounded-full border"
                    style={{
                      borderColor:
                        state === 'writing'
                          ? 'var(--color-signal)'
                          : 'var(--color-muted-foreground)',
                      background:
                        state === 'writing' ? 'var(--color-signal)' : 'var(--color-canvas)',
                    }}
                  />
                </span>
                <span className="label-mono w-7 text-faint">
                  {index + 1}.{position + 1}
                </span>
                <span className="flex-1 text-soft">{title}</span>
                <span
                  className="label-mono pr-2"
                  style={{
                    opacity: ramp(frame, at(3, 2), 20) * (1 - published),
                    color:
                      state === 'queued' ? 'var(--color-muted-foreground)' : 'var(--color-signal)',
                  }}
                >
                  {{ ready: 'Borrador', writing: 'Escribiendo', queued: 'En cola' }[state]}
                </span>
              </div>
            )
          })}
        </div>
      ))}
    </div>
  )
}
