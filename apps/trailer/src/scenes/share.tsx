import { AbsoluteFill, Easing, useCurrentFrame } from 'remotion'
import { LockIcon } from 'lucide-react'
import { COURSE } from '../course'
import { AppShot, COVER_PALETTE, headline, mix, ramp, Rings, Words } from '../kit'
import { CUES } from '../timeline'

const { members } = CUES.share
const PEOPLE = ['Tú', 'Valentina', 'Mateo', 'Camila']

export function Share() {
  const frame = useCurrentFrame()
  const swap = ramp(frame, members - 14, 44, Easing.bezier(0.7, 0, 0.15, 1))
  return (
    <AbsoluteFill>
      {swap < 1 ? (
        <AbsoluteFill style={{ opacity: 1 - swap }}>
          <AppShot
            name="courses"
            scale={mix(1.12, 1.2, ramp(frame, 0, 130, Easing.linear)) + swap * 0.5}
            origin={[0.64, 0.4]}
            tilt={[7, mix(-9, -5, ramp(frame, 0, 130))]}
          />
          <div
            className="bg-canvas"
            style={{ position: 'absolute', left: 0, bottom: 96, padding: '22px 60px 34px 110px' }}
          >
            <Words text="Estudia solo" start={10} style={headline} />
            <Words text="o con tu gente." start={20} style={headline} />
          </div>
        </AbsoluteFill>
      ) : null}
      {swap > 0 ? (
        <AbsoluteFill>
          <div style={{ position: 'absolute', left: 110, top: 128 }}>
            <Words text="El curso se comparte." start={members + 6} style={headline} />
            <Words
              text="Tu progreso es solo tuyo."
              start={members + 58}
              className="text-signal"
              style={headline}
            />
          </div>
          {PEOPLE.map((name, index) => {
            const enter = ramp(frame, members + index * 15 - 8, 44)
            const mine = index === 0
            return (
              <div
                key={name}
                style={{
                  position: 'absolute',
                  left: 110 + index * 432,
                  top: 440,
                  width: 404,
                  height: 520,
                  background: COVER_PALETTE[COURSE.cover],
                  opacity: enter,
                  transform: `translateY(${(1 - enter) * 160}px)`,
                }}
              >
                <Rings
                  seed={COURSE.seed}
                  count={12}
                  done={mine ? 6 * ramp(frame, members + 40, 80) : 0}
                  next={mine}
                  stroke={2.5}
                  turn={mix(90, 30, enter)}
                  style={{
                    position: 'absolute',
                    left: 42,
                    top: 40,
                    width: 320,
                    height: 320,
                    opacity: mine ? 1 : 0.6,
                  }}
                />
                <div style={{ position: 'absolute', left: 32, right: 32, bottom: 30 }}>
                  <div style={{ fontSize: 40, fontWeight: 500, letterSpacing: '-0.03em' }}>
                    {name}
                  </div>
                  <div
                    className={`label-hud flex items-center ${mine ? 'text-signal' : 'text-soft'}`}
                    style={{ gap: 12, marginTop: 8 }}
                  >
                    {mine ? (
                      '6 / 12'
                    ) : (
                      <>
                        <LockIcon size={18} /> Privado
                      </>
                    )}
                  </div>
                </div>
              </div>
            )
          })}
        </AbsoluteFill>
      ) : null}
    </AbsoluteFill>
  )
}
