import type { ReactNode } from 'react'
import { Audio } from '@remotion/media'
import { AbsoluteFill, Sequence, staticFile, useCurrentFrame } from 'remotion'
import { Opening, ramp, Rings } from './kit'
import { Connect } from './scenes/connect'
import { Create } from './scenes/create'
import { Finale } from './scenes/finale'
import { Hook } from './scenes/hook'
import { Lesson } from './scenes/lesson'
import { Own } from './scenes/own'
import { Progress } from './scenes/progress'
import { Quiz } from './scenes/quiz'
import { Reveal } from './scenes/reveal'
import { Share } from './scenes/share'
import { BAR, CHAPTERS, SCENES, type SceneName } from './timeline'

/** Frames a scene stays under the one that opens over it. */
const OVERLAP = 48

function Scene({
  from,
  to,
  children,
}: {
  from: SceneName
  to: keyof typeof SCENES
  children: ReactNode
}) {
  const start = SCENES[from] * BAR
  return (
    <Sequence
      from={start}
      durationInFrames={SCENES[to] * BAR - start + (to === 'end' ? 0 : OVERLAP)}
      name={from}
    >
      {children}
    </Sequence>
  )
}

export function Trailer() {
  return (
    <AbsoluteFill className="bg-canvas font-sans text-ink">
      <Audio src={staticFile('music.wav')} />
      <Scene from="hook" to="reveal">
        <Hook />
      </Scene>
      <Scene from="reveal" to="create">
        <Reveal />
      </Scene>
      <Scene from="create" to="read">
        <Opening seed="learnia" from={[1580, 540]}>
          <Create />
        </Opening>
      </Scene>
      {/* Reading and asking share one shot. */}
      <Scene from="read" to="quiz">
        <Opening seed="97aa682f-9fc9-465c-95e4-867fc6fa4ffc" from={[1640, 180]}>
          <Lesson />
        </Opening>
      </Scene>
      <Scene from="quiz" to="progress">
        <Opening seed="cielo" from={[1420, 330]}>
          <Quiz />
        </Opening>
      </Scene>
      <Scene from="progress" to="share">
        <Opening seed="97aa682f-9fc9-465c-95e4-867fc6fa4ffc" from={[1610, 540]}>
          <Progress />
        </Opening>
      </Scene>
      <Scene from="share" to="connect">
        <Opening seed="curso-3" from={[1810, 700]}>
          <Share />
        </Opening>
      </Scene>
      <Scene from="connect" to="own">
        <Opening seed="curso-10" from={[312, 640]}>
          <Connect />
        </Opening>
      </Scene>
      <Scene from="own" to="finale">
        <Own />
      </Scene>
      <Scene from="finale" to="end">
        <Finale />
      </Scene>
      <Corner />
    </AbsoluteFill>
  )
}

/** Name, chapter, and a plate that inks one ring per chapter: the setup for the ending. */
function Corner() {
  const frame = useCurrentFrame()
  const end = SCENES.finale * BAR
  const start = SCENES.create * BAR
  if (frame < start || frame >= end) return null
  const index = CHAPTERS.findLastIndex(({ scene }) => frame >= SCENES[scene] * BAR)
  const chapter = SCENES[CHAPTERS[index]!.scene] * BAR
  // The statements flip to ink on every beat: the corner follows by inverting.
  return (
    <div style={{ mixBlendMode: 'difference', opacity: ramp(frame, start + 30, 30) }}>
      <div
        className="label-hud"
        style={{ position: 'absolute', left: 110, top: 46, letterSpacing: '0.24em' }}
      >
        Learnia
      </div>
      <div
        className="label-hud"
        style={{ position: 'absolute', right: 164, top: 46, overflow: 'hidden' }}
      >
        <span
          style={{
            display: 'block',
            transform: `translateY(${(1 - ramp(frame, chapter + 20, 30)) * 110}%)`,
          }}
        >
          {CHAPTERS[index]!.label}
        </span>
      </div>
      <Rings
        seed="learnia"
        count={CHAPTERS.length}
        done={index === 0 ? 0 : index - 1 + ramp(frame, chapter + 14, 34)}
        todo={0.25}
        stroke={1.75}
        style={{ position: 'absolute', left: 1782, top: 28, width: 64, height: 64 }}
      />
    </div>
  )
}
