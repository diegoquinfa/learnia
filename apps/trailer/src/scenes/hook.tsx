import { AbsoluteFill, Easing, useCurrentFrame } from 'remotion'
import { FINISHED, WALL } from '../course'
import { COVER_PALETTE, headline, keys, mix, OUT, ramp, Rings, Words } from '../kit'
import { at, CUES } from '../timeline'

const COLUMNS = 8
const CELL = 300
const GAP = 16

/** The wall of saved courses. `ink` finishes every course, spreading from the finished one. */
export function Wall({
  shown = 48,
  dim = 0,
  ink = 0,
}: {
  shown?: number
  dim?: number
  ink?: number
}) {
  return (
    <div
      style={{
        position: 'relative',
        width: COLUMNS * (CELL + GAP) - GAP,
        height: 6 * (CELL + GAP) - GAP,
      }}
    >
      {WALL.map((course, index) => {
        const column = index % COLUMNS
        const row = Math.floor(index / COLUMNS)
        // Plates land outwards from the finished one.
        const distance = Math.hypot(
          column - (FINISHED % COLUMNS),
          row - Math.floor(FINISHED / COLUMNS),
        )
        const order = ORDER.indexOf(index)
        const born = OUT(Math.min(1, Math.max(0, (shown - order) / 2.2)))
        if (born === 0) return null
        const alive = index === FINISHED
        const shade = alive ? 0 : dim
        const finished = OUT(Math.min(1, Math.max(0, ink * 7 - distance)))
        return (
          <div
            key={course.seed}
            style={{
              position: 'absolute',
              left: column * (CELL + GAP),
              top: row * (CELL + GAP),
              width: CELL,
              height: CELL,
              padding: 30,
              background: `color-mix(in oklab, ${COVER_PALETTE[course.cover]} ${100 - shade * 88}%, var(--color-canvas))`,
              opacity: born * (1 - shade * 0.35),
              transform: `scale(${mix(1.35, 1, born)})`,
            }}
          >
            <Rings
              seed={course.seed}
              count={course.lessons}
              done={alive ? course.lessons : mix(course.done, course.lessons, finished)}
              todo={0.2 - shade * 0.1}
              stroke={3}
              turn={30 + 40 * (1 - born)}
              style={{ width: '100%', height: '100%', opacity: 1 - shade * 0.45 }}
            />
          </div>
        )
      })}
    </div>
  )
}

const ORDER = WALL.map((_, index) => index).toSorted((a, b) => rank(a) - rank(b))
function rank(index: number) {
  const x = (index % COLUMNS) - (FINISHED % COLUMNS)
  const y = Math.floor(index / COLUMNS) - Math.floor(FINISHED / COLUMNS)
  return Math.hypot(x, y * 1.2) + ((index * 13) % 7) * 0.06
}

/** Places the wall so the finished course sits at a point of the screen. */
export function wallTransform(scale: number, x: number, y: number) {
  const left = (FINISHED % COLUMNS) * (CELL + GAP) + CELL / 2
  const top = Math.floor(FINISHED / COLUMNS) * (CELL + GAP) + CELL / 2
  return `translate(${x - left * scale}px, ${y - top * scale}px) scale(${scale})`
}

export function Hook() {
  const frame = useCurrentFrame()
  const { drop, punch } = CUES.hook
  // One plate becomes a wall, faster and faster.
  const shown = keys(frame, [0, drop - 14], [1, 50], Easing.in(Easing.quad))
  const count = Math.min(48, Math.max(1, Math.floor(shown)))
  const dim = ramp(frame, drop, 16)
  const dive = ramp(frame, punch + 34, 88, Easing.in(Easing.poly(4)))
  const scale =
    keys(frame, [0, drop - 6], [2.3, 0.78], Easing.bezier(0.5, 0, 0.3, 1)) +
    ramp(frame, drop, 160) * 0.06 +
    dive * 9
  const shake =
    frame > drop ? Math.exp(-(frame - drop) / 7) * Math.sin((frame - drop) * 1.9) * 12 : 0
  const x = mix(1330, 960, dive)
  return (
    <AbsoluteFill className="bg-canvas">
      <AbsoluteFill
        style={{ transform: `rotate(${keys(frame, [0, drop], [-7, -3]) * (1 - dive)}deg)` }}
      >
        <div
          style={{
            position: 'absolute',
            transformOrigin: '0 0',
            transform: wallTransform(scale, x + shake, 540),
          }}
        >
          <Wall shown={shown} dim={dim} />
        </div>
      </AbsoluteFill>
      <div
        style={{
          position: 'absolute',
          left: 0,
          bottom: 110,
          opacity: 1 - ramp(frame, punch + 70, 16),
        }}
      >
        {frame < drop ? (
          <div
            className="bg-canvas"
            style={{ ...headline, fontSize: 168, padding: '26px 60px 34px 110px' }}
          >
            <Words text="Guardaste" start={-12} />
            <span className="tabular-nums">
              {count} {count === 1 ? 'curso.' : 'cursos.'}
            </span>
          </div>
        ) : (
          <div
            className="bg-canvas"
            style={{ ...headline, fontSize: 168, padding: '26px 60px 34px 110px' }}
          >
            <Words text="Terminaste" start={drop - 14} step={2} />
            <Words text="uno." start={drop - 6} className="text-signal" />
          </div>
        )}
      </div>
      {frame >= punch - 4 ? (
        <div
          className="bg-ink text-canvas"
          style={{
            position: 'absolute',
            left: 110,
            bottom: 545,
            fontSize: 54,
            fontWeight: 500,
            letterSpacing: '-0.03em',
            padding: '12px 26px 16px',
            transform: `scale(${mix(1.3, 1, ramp(frame, punch - 4, 16))})`,
            transformOrigin: '0 100%',
            opacity: ramp(frame, punch - 4, 6) - ramp(frame, punch + 70, 16),
          }}
        >
          ¿Te suena?
        </div>
      ) : null}
      <AbsoluteFill className="bg-canvas" style={{ opacity: ramp(frame, at(4) - 6, 6) }} />
    </AbsoluteFill>
  )
}
