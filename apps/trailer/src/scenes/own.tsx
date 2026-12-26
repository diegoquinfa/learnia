import { AbsoluteFill, useCurrentFrame } from 'remotion'
import { headline, mix, ramp, Rings } from '../kit'
import { at, CUES } from '../timeline'

const LINES = [
  'Código abierto.',
  'En tu propia nube.',
  'Con tu clave de IA.',
  'En español e inglés.',
  'Tuyo de verdad.',
]

/** One statement per beat, flipping between canvas and ink. */
export function Own() {
  const frame = useCurrentFrame()
  const index = CUES.own.words.findLastIndex((start) => frame >= start)
  const local = frame - CUES.own.words[index]!
  const last = index === LINES.length - 1
  const light = index % 2 === 1
  const hit = ramp(local, 0, 22)
  return (
    <AbsoluteFill
      style={{
        background: light ? 'var(--color-ink)' : 'var(--color-canvas)',
        color: light ? 'var(--color-canvas)' : 'var(--color-ink)',
      }}
    >
      <div
        style={{
          position: 'absolute',
          left: 960,
          top: -160,
          width: 1400,
          height: 1400,
          filter: light ? 'invert(1)' : undefined,
        }}
      >
        <Rings
          seed={`own-${index}`}
          count={10}
          done={(index + 1) * 2}
          stroke={3}
          turn={30 + local * 0.5 + (1 - hit) * 60}
          style={{ width: '100%', height: '100%', opacity: 0.55 }}
        />
      </div>
      <div
        style={{
          ...headline,
          position: 'absolute',
          left: 110,
          top: 420,
          fontSize: 184,
          letterSpacing: '-0.055em',
          whiteSpace: 'nowrap',
          transformOrigin: '0 60%',
          transform: `scale(${mix(1.12, 1, hit) + local * (last ? 0.0003 : 0.0008)})`,
        }}
      >
        {LINES[index]}
      </div>
      <div
        className="label-hud"
        style={{ position: 'absolute', left: 118, top: 670, opacity: 0.7 * ramp(frame, at(0), 1) }}
      >
        {String(index + 1).padStart(2, '0')} / 05
      </div>
    </AbsoluteFill>
  )
}
