import type { CSSProperties, ReactNode } from 'react'
import { AbsoluteFill, Easing, Img, interpolate, staticFile, useCurrentFrame } from 'remotion'
import { COVER_PALETTE, type CoverColor } from '#/shared/ui/course-cover'
import { contourPath } from '#/features/learning/lib/course-rings'

export { COVER_PALETTE, type CoverColor }

export const OUT = Easing.bezier(0.16, 1, 0.3, 1) // the app's --ease-out-expo
export const IN_OUT = Easing.bezier(0.76, 0, 0.24, 1)
const clamp = { extrapolateLeft: 'clamp', extrapolateRight: 'clamp' } as const

/** 0 to 1 from `start`, over `length` frames. */
export const ramp = (frame: number, start: number, length: number, easing = OUT) =>
  interpolate(frame, [start, start + length], [0, 1], { ...clamp, easing })

/** Piecewise value with an eased segment between every pair of keyframes. */
export const keys = (frame: number, frames: number[], values: number[], easing = IN_OUT) =>
  interpolate(frame, frames, values, { ...clamp, easing })

export const mix = (a: number, b: number, t: number) => a + (b - a) * t

/** The app's course relief: one ring per lesson, first lesson at the center. */
export function Rings({
  seed,
  count,
  done,
  next = false,
  shown = count,
  turn = 30,
  stroke = 2,
  todo = 0.2,
  className,
  style,
}: {
  seed: string
  count: number
  /** Inked rings; the fraction draws the ring in progress. */
  done: number
  /** Marks the first pending ring in lilac. */
  next?: boolean
  /** Rings that exist so far; the fraction grows the newest one. */
  shown?: number
  turn?: number
  stroke?: number
  todo?: number
  className?: string
  style?: CSSProperties
}) {
  const path = contourPath(seed)
  return (
    <svg
      viewBox="-500 -500 1000 1000"
      className={className}
      style={{ fill: 'none', overflow: 'visible', ...style }}
    >
      {Array.from({ length: count }, (_, index) => {
        const born = Math.min(1, Math.max(0, shown - index))
        if (born === 0) return null
        const ink = Math.min(1, Math.max(0, done - index))
        const size = (index + 1) / count
        const isNext = next && ink === 0 && done >= index && done > index - 1
        return (
          <g
            // Rings never reorder.
            // oxlint-disable-next-line react/no-array-index-key
            key={index}
            transform={`rotate(${size * turn}) scale(${size * mix(0.8, 1, born)})`}
            opacity={born}
            strokeWidth={stroke}
          >
            <path
              d={path}
              vectorEffect="non-scaling-stroke"
              stroke={isNext ? 'var(--color-signal)' : 'var(--color-ink)'}
              opacity={isNext ? 1 : todo}
            />
            {ink > 0 ? (
              <path
                d={path}
                vectorEffect="non-scaling-stroke"
                stroke="var(--color-ink)"
                opacity={ink}
              />
            ) : null}
          </g>
        )
      })}
    </svg>
  )
}

/** Words that rise from behind a line, one after another. */
export function Words({
  text,
  start = 0,
  step = 4,
  out,
  className,
  style,
}: {
  text: string
  start?: number
  step?: number
  /** Frame when the words leave upwards. */
  out?: number
  className?: string
  style?: CSSProperties
}) {
  const frame = useCurrentFrame()
  return (
    <span className={className} style={{ display: 'block', ...style }}>
      {text.split(' ').map((word, index) => {
        const enter = ramp(frame, start + index * step, 34)
        const leave =
          out === undefined ? 0 : ramp(frame, out + index * 1.5, 18, Easing.in(Easing.cubic))
        return (
          <span
            // Fixed copy: words never reorder.
            // oxlint-disable-next-line react/no-array-index-key
            key={index}
            style={{
              display: 'inline-block',
              overflow: 'clip',
              overflowClipMargin: '0.02em',
              verticalAlign: 'top',
              padding: '0.08em 0.03em 0.16em',
              margin: '-0.08em 0.21em -0.16em -0.03em',
            }}
          >
            <span
              style={{
                display: 'inline-block',
                transform: `translateY(${(1 - enter) * 115 - leave * 120}%) rotate(${(1 - enter) * 5}deg)`,
                transformOrigin: '0 100%',
              }}
            >
              {word}
            </span>
          </span>
        )
      })}
    </span>
  )
}

export const headline: CSSProperties = {
  fontSize: 104,
  lineHeight: 1.02,
  fontWeight: 500,
  letterSpacing: '-0.045em',
}

/** Text typed between two frames, with its caret. */
export function Typed({
  text,
  from,
  to,
  caret = true,
}: {
  text: string
  from: number
  to: number
  caret?: boolean
}) {
  const frame = useCurrentFrame()
  const shown = Math.floor(interpolate(frame, [from, to], [0, text.length], clamp))
  const blink = frame < to + 4 || Math.floor(frame / 24) % 2 === 0
  return (
    <span>
      {text.slice(0, shown)}
      {caret && frame >= from - 20 ? (
        <span
          style={{
            display: 'inline-block',
            width: 2,
            height: '1.05em',
            marginLeft: 2,
            verticalAlign: '-0.18em',
            background: 'var(--color-signal)',
            opacity: blink ? 1 : 0,
          }}
        />
      ) : null}
      {/* Holds the final size, so the box never jumps. */}
      <span style={{ opacity: 0 }}>{text.slice(shown)}</span>
    </span>
  )
}

/** An app surface: flat, square, one hairline. `zoom` keeps its text sharp. */
export function Surface({
  width,
  height,
  zoom = 1.5,
  tilt = [0, 0],
  children,
  className = 'bg-canvas',
  style,
}: {
  width: number
  height: number
  zoom?: number
  /** Degrees around X and Y. */
  tilt?: [number, number]
  children: ReactNode
  className?: string
  style?: CSSProperties
}) {
  return (
    <div style={{ perspective: 2400, position: 'absolute', width, height, ...style }}>
      <div
        className={`${className} border border-line-strong`}
        style={{
          width,
          height,
          overflow: 'hidden',
          transform: `rotateX(${tilt[0]}deg) rotateY(${tilt[1]}deg)`,
        }}
      >
        <div style={{ zoom, width: width / zoom, height: height / zoom, position: 'relative' }}>
          {children}
        </div>
      </div>
    </div>
  )
}

/** A pointer that travels between points and presses on `clicks`. */
export function Cursor({
  path,
  clicks = [],
}: {
  path: Array<[frame: number, x: number, y: number]>
  clicks?: number[]
}) {
  const frame = useCurrentFrame()
  const frames = path.map(([time]) => time)
  const x = keys(
    frame,
    frames,
    path.map(([, left]) => left),
  )
  const y = keys(
    frame,
    frames,
    path.map(([, , top]) => top),
  )
  const press = clicks.reduce(
    (max, click) =>
      Math.max(max, interpolate(frame, [click - 6, click, click + 10], [0, 1, 0], clamp)),
    0,
  )
  return (
    <div
      style={{
        position: 'absolute',
        left: x,
        top: y,
        opacity: ramp(frame, frames[0]!, 14),
        zIndex: 20,
      }}
    >
      {clicks.map((click) => {
        const wave = ramp(frame, click, 34)
        return wave > 0 && wave < 1 ? (
          <span
            key={click}
            style={{
              position: 'absolute',
              left: -60 * wave,
              top: -60 * wave,
              width: 120 * wave,
              height: 120 * wave,
              border: '2px solid var(--color-signal)',
              borderRadius: '50%',
              opacity: 1 - wave,
            }}
          />
        ) : null
      })}
      <svg
        width="40"
        height="40"
        viewBox="0 0 24 24"
        style={{ transform: `scale(${1 - press * 0.22})`, transformOrigin: '10% 10%' }}
      >
        <path
          d="M3 2l7.5 19 2.7-8 8-2.8z"
          fill="var(--color-ink)"
          stroke="var(--color-canvas)"
          strokeWidth="1.4"
          strokeLinejoin="round"
        />
      </svg>
    </div>
  )
}

/** The primary button of the app; `press` is the frame it is clicked. */
export function AppButton({
  children,
  press,
  className = '',
}: {
  children: ReactNode
  press?: number
  className?: string
}) {
  const frame = useCurrentFrame()
  const hover = press === undefined ? 0 : ramp(frame, press - 14, 10) - ramp(frame, press + 26, 20)
  const down =
    press === undefined ? 0 : interpolate(frame, [press - 4, press, press + 12], [0, 1, 0], clamp)
  return (
    <span
      className={`inline-flex h-11 items-center gap-2 px-5 text-sm font-medium whitespace-nowrap text-canvas ${className}`}
      style={{
        background: `color-mix(in oklab, var(--color-signal) ${hover * 100}%, var(--color-ink))`,
        transform: `scale(${1 - down * 0.04})`,
      }}
    >
      {children}
    </span>
  )
}

export function Progress({
  value,
  max,
  className = '',
}: {
  value: number
  max: number
  className?: string
}) {
  return (
    <div className={`flex items-center gap-4 ${className}`}>
      <div className="h-px flex-1 bg-line-strong">
        <div className="h-full bg-signal" style={{ width: `${(value / max) * 100}%` }} />
      </div>
      <span className="label-mono text-soft tabular-nums">
        {Math.floor(value)} / {max}
      </span>
    </div>
  )
}

/** Scales the app's contour to pixels around a point, for `clip-path`. */
function contourClip(seed: string, scale: number, x: number, y: number) {
  let horizontal = false
  return contourPath(seed).replace(/-?\d+(\.\d+)?/g, (value) => {
    horizontal = !horizontal
    return (Number(value) * scale + (horizontal ? x : y)).toFixed(1)
  })
}

const WIPE = 46

/** Opens a scene through a growing course relief, its rings running ahead of the edge. */
export function Opening({
  seed,
  from = [960, 540],
  background = 'var(--color-canvas)',
  children,
}: {
  seed: string
  from?: [number, number]
  background?: string
  children: ReactNode
}) {
  const frame = useCurrentFrame()
  const open = ramp(frame, 0, WIPE, Easing.bezier(0.6, 0, 0.2, 1))
  const [x, y] = from
  // The relief is at least 0.75 of its reach, so this always covers the far corner.
  const reach = Math.hypot(Math.max(x, 1920 - x), Math.max(y, 1080 - y)) / 330
  const closed = frame < WIPE
  return (
    // Isolated, so a cursor never shows over the scene that covers it.
    <AbsoluteFill style={{ isolation: 'isolate' }}>
      <AbsoluteFill
        style={{
          background,
          clipPath: closed ? `path('${contourClip(seed, open * reach, x, y)}')` : undefined,
        }}
      >
        {children}
      </AbsoluteFill>
      {closed ? (
        <svg width="1920" height="1080" style={{ position: 'absolute', fill: 'none' }}>
          {[1, 1.09, 1.22, 1.4].map((ahead, index) => (
            <path
              key={ahead}
              d={contourClip(seed, open * reach * ahead, x, y)}
              stroke={index === 0 ? 'var(--color-signal)' : 'var(--color-ink)'}
              strokeWidth={index === 0 ? 4 : 2}
              opacity={(1 - index * 0.26) * (1 - open * 0.5)}
            />
          ))}
        </svg>
      ) : null}
    </AbsoluteFill>
  )
}

/** A real capture of the app, filling the screen and seen by a moving camera. */
export function AppShot({
  name,
  scale,
  origin,
  tilt = [0, 0],
  opacity = 1,
}: {
  name: 'home' | 'course' | 'courses'
  scale: number
  /** Point the camera pushes into, from 0 to 1. */
  origin: [number, number]
  tilt?: [number, number]
  opacity?: number
}) {
  return (
    <AbsoluteFill style={{ perspective: 2400, opacity }}>
      <div
        style={{
          width: 1920,
          height: 1080,
          position: 'relative',
          transformOrigin: `${origin[0] * 100}% ${origin[1] * 100}%`,
          transform: `scale(${scale}) rotateX(${tilt[0]}deg) rotateY(${tilt[1]}deg)`,
        }}
      >
        <Img src={staticFile(`app/${name}.png`)} style={{ width: 1920, height: 1080 }} />
        {/* The trailer's own header goes here; this also hides who took the capture. */}
        <div
          className="bg-canvas"
          style={{ position: 'absolute', left: 0, right: 0, top: 0, height: 78 }}
        />
      </div>
    </AbsoluteFill>
  )
}
