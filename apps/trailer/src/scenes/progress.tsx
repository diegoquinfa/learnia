import { AbsoluteFill, Easing, random, useCurrentFrame } from 'remotion'
import { COURSE } from '../course'
import { AppShot, COVER_PALETTE, headline, keys, mix, ramp, Rings, Words } from '../kit'
import { at, CUES } from '../timeline'

const { ring, rhythm } = CUES.progress
const DAYS = Array.from({ length: 84 }, (_, day) => {
  const pace = 0.35 + (day / 84) * 0.65
  return random(`rest${day}`) > 0.42 + pace * 0.42 ? 0 : 0.18 + random(`work${day}`) * 0.82 * pace
})
const STATS = [
  ['Lecciones', 46],
  ['Cuestionarios', 21],
  ['Días', DAYS.filter(Boolean).length],
] as const

export function Progress() {
  const frame = useCurrentFrame()
  const pull = ramp(frame, at(0, 3), 56, Easing.bezier(0.7, 0, 0.15, 1))
  const swap = ramp(frame, rhythm - 10, 40, Easing.bezier(0.7, 0, 0.15, 1))
  return (
    <AbsoluteFill>
      {/* 1. The ring closes, and the camera pulls out to the real home page */}
      {swap < 1 ? (
        <AbsoluteFill style={{ transform: `translateY(${-swap * 1080}px)` }}>
          <AppShot
            name="home"
            scale={mix(2.6, 1.2, pull) + ramp(frame, at(1), 150, Easing.linear) * 0.04}
            origin={[mix(0.6207, 0.62, pull), mix(0.462, 0.1, pull)]}
            tilt={[pull * 5, mix(0, 6, pull)]}
          />
          <AbsoluteFill
            style={{
              background: COVER_PALETTE[COURSE.cover],
              opacity: 1 - ramp(frame, at(0, 3) + 4, 30),
            }}
          >
            <Rings
              seed={COURSE.seed}
              count={12}
              done={mix(5, 6, ramp(frame, ring - 6, 26))}
              next
              todo={0.25}
              stroke={4}
              turn={mix(-30, 30, ramp(frame, 0, 100))}
              style={{
                position: 'absolute',
                left: 960,
                top: -110,
                width: 1300,
                height: 1300,
                transform: `scale(${mix(1.25, 1, ramp(frame, 0, 100)) - pull * 0.35})`,
              }}
            />
          </AbsoluteFill>
        </AbsoluteFill>
      ) : null}
      <div
        className="bg-canvas"
        style={{
          position: 'absolute',
          left: 0,
          bottom: 96,
          padding: '22px 60px 34px 110px',
          transform: `translateY(${-swap * 1080}px)`,
          opacity: ramp(frame, 4, 14),
        }}
      >
        <Words text="Siempre sabes" start={8} style={headline} />
        <Words text="qué sigue." start={20} className="text-signal" style={headline} />
      </div>
      {/* 2. Twelve weeks of study, one line per day */}
      {swap > 0 ? (
        <AbsoluteFill
          className="bg-canvas"
          style={{ transform: `translateY(${(1 - swap) * 1080}px)` }}
        >
          <Words
            text="Sin rachas. Sin culpa."
            start={rhythm + 10}
            style={{ ...headline, position: 'absolute', left: 110, top: 128 }}
          />
          <Words
            text="Solo tu ritmo."
            start={rhythm + 50}
            className="text-signal"
            style={{ ...headline, position: 'absolute', left: 110, top: 240 }}
          />
          <div
            style={{
              position: 'absolute',
              right: 110,
              top: 150,
              display: 'flex',
              gap: 70,
              textAlign: 'right',
            }}
          >
            {STATS.map(([label, value]) => (
              <div key={label}>
                <div
                  className="tabular-nums"
                  style={{ fontSize: 88, fontWeight: 500, letterSpacing: '-0.04em', lineHeight: 1 }}
                >
                  {Math.round(
                    value *
                      keys(frame, [rhythm + 16, rhythm + 120], [0, 1], Easing.out(Easing.cubic)),
                  )}
                </div>
                <div className="label-hud text-muted-foreground" style={{ marginTop: 14 }}>
                  {label}
                </div>
              </div>
            ))}
          </div>
          <div
            style={{
              position: 'absolute',
              left: 110,
              right: 110,
              bottom: 130,
              height: 500,
              display: 'flex',
              alignItems: 'flex-end',
              justifyContent: 'space-between',
            }}
          >
            {DAYS.map((work, day) => {
              const today = day === DAYS.length - 1
              return (
                <span
                  // Days never reorder.
                  // oxlint-disable-next-line react/no-array-index-key
                  key={day}
                  className={today ? 'bg-signal' : work > 0 ? 'bg-ink' : 'bg-line-strong'}
                  style={{
                    width: today ? 6 : 4,
                    height: `${today ? 100 : Math.max(4, work * 100)}%`,
                    transformOrigin: '50% 100%',
                    transform: `scaleY(${ramp(frame, rhythm + 8 + day * 1.3, 44)})`,
                  }}
                />
              )
            })}
          </div>
          <div
            className="label-hud text-muted-foreground"
            style={{
              position: 'absolute',
              left: 110,
              right: 110,
              bottom: 76,
              display: 'flex',
              justifyContent: 'space-between',
            }}
          >
            <span>Hace 12 semanas</span>
            <span className="text-signal">Hoy</span>
          </div>
        </AbsoluteFill>
      ) : null}
    </AbsoluteFill>
  )
}
