import { AbsoluteFill, Easing, useCurrentFrame } from 'remotion'
import { headline, mix, ramp, Rings, Words } from '../kit'
import { at, CHAPTERS, CUES } from '../timeline'
import { Wall, wallTransform } from './hook'

const { complete, logo } = CUES.finale

/** The trailer was a course too: its plate closes, and the wall of the hook gets finished. */
export function Finale() {
  const frame = useCurrentFrame()
  const grow = ramp(frame, 0, 64, Easing.bezier(0.7, 0, 0.15, 1))
  const done = CHAPTERS.length - 1 + ramp(frame, complete - 10, 24)
  const pull = ramp(frame, at(2) - 16, 100, Easing.bezier(0.7, 0, 0.15, 1))
  const end = ramp(frame, logo - 4, 14)
  const ink = ramp(frame, at(2) + 40, 66, Easing.inOut(Easing.quad))
  return (
    <AbsoluteFill className="bg-canvas">
      {pull > 0 && end < 1 ? (
        <div style={{ position: 'absolute', opacity: 1 - end }}>
          <div
            style={{
              position: 'absolute',
              transformOrigin: '0 0',
              transform: wallTransform(mix(3.2, 0.88, pull), 960, 540),
            }}
          >
            <Wall dim={0} ink={ink} />
          </div>
        </div>
      ) : null}
      {pull < 1 ? (
        <>
          <Rings
            seed="learnia"
            count={CHAPTERS.length}
            done={done}
            stroke={mix(2, 4, grow)}
            turn={30 + grow * 60}
            style={{
              position: 'absolute',
              // Grows from the corner plate that followed the whole video.
              left: mix(1782, 1000, grow),
              top: mix(28, 140, grow),
              width: mix(64, 800, grow),
              height: mix(64, 800, grow),
              opacity: 1 - ramp(frame, at(2) - 16, 26),
            }}
          />
          <div style={{ position: 'absolute', left: 110, top: 340 }}>
            <Words
              text="Este sí"
              start={complete - 4}
              out={at(2) - 20}
              style={{ ...headline, fontSize: 150 }}
            />
            <Words
              text="lo terminaste."
              start={complete + 4}
              out={at(2) - 16}
              style={{ ...headline, fontSize: 150 }}
            />
            <div
              className="label-hud text-correct tabular-nums"
              style={{
                fontSize: 30,
                marginTop: 34,
                opacity: ramp(frame, complete, 16) - ramp(frame, at(2) - 22, 12),
              }}
            >
              ✓ 8 / 8
            </div>
          </div>
        </>
      ) : null}
      {frame > at(2) && end < 1 ? (
        <div
          className="bg-canvas"
          style={{
            position: 'absolute',
            left: 0,
            bottom: 110,
            padding: '26px 60px 34px 110px',
            opacity: 1 - end,
          }}
        >
          <div className="tabular-nums" style={{ ...headline, fontSize: 168, width: 900 }}>
            Quedan {Math.round(47 * (1 - ink))}.
          </div>
        </div>
      ) : null}
      {frame >= logo - 4 ? <Logo frame={frame - logo} /> : null}
    </AbsoluteFill>
  )
}

function Logo({ frame }: { frame: number }) {
  return (
    <AbsoluteFill
      className="bg-canvas"
      style={{ opacity: 1 - ramp(frame, at(3) - 34, 30, Easing.linear) }}
    >
      <Rings
        seed="learnia"
        count={14}
        done={14}
        stroke={2.5}
        turn={mix(150, 30, ramp(frame, 0, 130)) + frame * 0.04}
        style={{
          position: 'absolute',
          left: 1010,
          top: -20,
          width: 1120,
          height: 1120,
          transform: `scale(${mix(1.5, 1, ramp(frame, 0, 100))})`,
        }}
      />
      <div style={{ position: 'absolute', left: 110, top: 330 }}>
        <Words
          text="Learnia"
          start={0}
          style={{ ...headline, fontSize: 250, letterSpacing: '-0.06em', marginLeft: -12 }}
        />
        <Words
          text="Aprende hasta el final."
          start={24}
          className="text-signal"
          style={{ fontSize: 64, fontWeight: 500, letterSpacing: '-0.035em', marginTop: 34 }}
        />
        <div
          className="label-hud text-muted-foreground"
          style={{ marginTop: 64, opacity: ramp(frame, 60, 30) }}
        >
          Código abierto <span className="text-faint">/</span> Autoalojado{' '}
          <span className="text-faint">/</span> Con IA y MCP
        </div>
      </div>
    </AbsoluteFill>
  )
}
