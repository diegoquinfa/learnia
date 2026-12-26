import { AbsoluteFill, Easing, useCurrentFrame } from 'remotion'
import { headline, keys, mix, ramp, Rings, Words } from '../kit'
import { contourPath } from '#/features/learning/lib/course-rings'
import { at } from '../timeline'

/** Flies through the relief, then the rings settle beside the name. */
export function Reveal() {
  const frame = useCurrentFrame()
  const settle = ramp(frame, at(0, 2), 90, Easing.bezier(0.7, 0, 0.15, 1))
  const path = contourPath('learnia')
  const speed = keys(frame, [0, at(1)], [0, 7.5], Easing.out(Easing.quad))
  return (
    <AbsoluteFill className="bg-canvas">
      <svg
        viewBox="-960 -540 1920 1080"
        style={{
          position: 'absolute',
          inset: 0,
          fill: 'none',
          opacity: 1 - ramp(frame, at(0, 3), 50),
        }}
      >
        {Array.from({ length: 22 }, (_, index) => {
          const depth = (index * 0.42 + speed) % 9.24
          const size = 0.012 * Math.exp(depth * 0.72)
          return (
            <path
              // Rings never reorder.
              // oxlint-disable-next-line react/no-array-index-key
              key={index}
              d={path}
              transform={`rotate(${depth * 24 + frame * 0.25}) scale(${size})`}
              vectorEffect="non-scaling-stroke"
              stroke={index % 7 === 3 ? 'var(--color-signal)' : 'var(--color-ink)'}
              strokeWidth={1.5 + depth * 0.7}
              opacity={Math.min(1, depth / 2.5) * 0.9}
            />
          )
        })}
      </svg>
      <div
        style={{
          position: 'absolute',
          width: 1180,
          height: 1180,
          left: mix(370, 990, settle),
          top: -50,
          transform: `scale(${mix(0.1, 1, ramp(frame, at(0, 1), 110))})`,
          opacity: ramp(frame, at(0, 2), 40),
        }}
      >
        <Rings
          seed="learnia"
          count={14}
          done={keys(frame, [at(1), at(2, 2)], [0, 9], Easing.inOut(Easing.quad))}
          next
          stroke={2.5}
          turn={30 + (1 - settle) * 160 + frame * 0.05}
          style={{ width: '100%', height: '100%' }}
        />
      </div>
      <div style={{ position: 'absolute', left: 110, top: 330 }}>
        <Words
          text="Learnia"
          start={at(0, 3)}
          style={{ ...headline, fontSize: 250, letterSpacing: '-0.06em', marginLeft: -12 }}
        />
        <Words
          text="Cada anillo, una lección terminada."
          start={at(1, 1)}
          className="text-soft"
          style={{ fontSize: 52, letterSpacing: '-0.03em', marginTop: 34 }}
        />
      </div>
    </AbsoluteFill>
  )
}
