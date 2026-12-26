import { AbsoluteFill, Easing, random, useCurrentFrame } from 'remotion'
import { Cursor, headline, keys, ramp, Words } from '../kit'
import { at, CUES } from '../timeline'

const { wrong, retry, right, score } = CUES.quiz
const OPTIONS = ['5 segundos', '10 segundos', '25 segundos', '60 segundos']
const POLE = [1420, 330] as const
const STARS = Array.from({ length: 520 }, (_, index) => ({
  angle: random(`angle${index}`) * 360,
  radius: 30 + Math.sqrt(random(`radius${index}`)) * 1650,
  light: 0.3 + random(`light${index}`) ** 3 * 0.7,
}))

/** The sky answers too: expose too long and the stars leave trails. */
function Sky({ trail, turn }: { trail: number; turn: number }) {
  return (
    <svg width="1920" height="1080" style={{ position: 'absolute', fill: 'none' }}>
      <g transform={`translate(${POLE[0]} ${POLE[1]}) rotate(${turn})`} strokeLinecap="round">
        {STARS.map(({ angle, radius, light }) => {
          const length = (2 * Math.PI * radius * trail) / 360
          return (
            <circle
              key={angle}
              r={radius}
              transform={`rotate(${angle - trail})`}
              stroke="var(--color-ink)"
              strokeWidth={2.4 + light ** 2 * 5}
              strokeDasharray={`${Math.max(0.01, length)} 99999`}
              opacity={light}
            />
          )
        })}
      </g>
    </svg>
  )
}

export function Quiz() {
  const frame = useCurrentFrame()
  // Trails grow after the wrong answer and rewind on the retry.
  const trail =
    keys(frame, [wrong + 6, wrong + 80], [0, 46], Easing.out(Easing.quad)) *
    (1 - ramp(frame, retry, 36, Easing.inOut(Easing.cubic)))
  const failed = frame >= wrong && frame < retry
  const solved = frame >= right
  const leave = ramp(frame, score - 8, 26, Easing.in(Easing.cubic))
  const ask = ramp(frame, at(0, 3), 40)
  return (
    <AbsoluteFill>
      {/* Dimmed behind the question, which must win over the sky. */}
      <AbsoluteFill
        style={{
          maskImage: `linear-gradient(90deg, rgb(0 0 0 / ${1 - 0.85 * ask * (1 - leave)}) 58%, black 74%)`,
        }}
      >
        <Sky trail={trail} turn={-frame * 0.012 - trail} />
      </AbsoluteFill>
      <Words
        text="¿De verdad lo aprendiste?"
        start={8}
        out={at(0, 3) - 6}
        style={{ ...headline, fontSize: 150, position: 'absolute', left: 110, top: 420 }}
      />
      <div
        style={{
          position: 'absolute',
          left: 110,
          top: 130,
          width: 1120,
          opacity: ask * (1 - leave),
          transform: `translateY(${(1 - ask) * 80 - leave * 80}px)`,
        }}
      >
        <div className="label-hud text-muted-foreground">Pregunta 1 / 5</div>
        <div
          style={{
            fontSize: 62,
            fontWeight: 500,
            letterSpacing: '-0.035em',
            lineHeight: 1.1,
            padding: '18px 0 40px',
          }}
        >
          Cambias a un lente de 50 mm. ¿Cuánto puedes exponer sin que las estrellas dejen rastro?
        </div>
        {OPTIONS.map((option, index) => {
          const isWrong = failed && index === 2
          const isRight = solved && index === 1
          const enter = ramp(frame, at(0, 3) + 8 + index * 5, 34)
          const shake = isWrong
            ? Math.exp(-(frame - wrong) / 8) * Math.sin((frame - wrong) * 1.3) * 16
            : 0
          const muted = (failed || solved) && !isWrong && !isRight
          return (
            <div
              key={option}
              className="flex items-center bg-canvas"
              style={{
                height: 92,
                marginBottom: 16,
                padding: '0 26px',
                gap: 26,
                fontSize: 34,
                border: `2px solid var(--color-${isRight ? 'correct' : isWrong ? 'ink' : 'line-strong'})`,
                color: `var(--color-${isRight ? 'correct' : isWrong ? 'ink' : 'soft'})`,
                opacity: enter * (muted ? 0.45 : 1),
                transform: `translateX(${(1 - enter) * 60 + shake}px)`,
              }}
            >
              <span
                className="label-hud flex items-center justify-center"
                style={{
                  width: 50,
                  height: 50,
                  letterSpacing: 0,
                  border: '2px solid currentColor',
                  background: isRight
                    ? 'var(--color-correct)'
                    : isWrong
                      ? 'var(--color-ink)'
                      : undefined,
                  color: isRight || isWrong ? 'var(--color-canvas)' : undefined,
                }}
              >
                {isRight ? '✓' : isWrong ? '✕' : 'ABCD'[index]}
              </span>
              {option}
            </div>
          )
        })}
      </div>
      {/* The explanation, where the trails turn */}
      <div
        style={{
          position: 'absolute',
          left: 1290,
          top: 540,
          width: 540,
          padding: '30px 34px 36px',
          background: 'var(--color-canvas)',
          opacity: ramp(frame, wrong + 16, 18) - ramp(frame, retry - 4, 14),
        }}
      >
        <Words
          text="Equivocarse también enseña."
          start={wrong + 16}
          style={{ ...headline, fontSize: 64 }}
        />
        <p
          className="text-soft"
          style={{ fontSize: 31, lineHeight: 1.4, letterSpacing: '-0.015em', marginTop: 26 }}
        >
          25 segundos era para 20 mm. Aquí, 500 ÷ 50 = 10.
        </p>
      </div>
      <div
        className="flex items-baseline"
        style={{ position: 'absolute', left: 110, top: 330, gap: 60 }}
      >
        {frame >= score - 4 ? (
          <div>
            <div className="label-hud text-soft" style={{ opacity: ramp(frame, score, 20) }}>
              Tu puntuación
            </div>
            <Words
              text="5 de 5"
              start={score - 4}
              className="text-correct tabular-nums"
              style={{ ...headline, fontSize: 300, letterSpacing: '-0.06em' }}
            />
            <div style={{ display: 'flex', gap: 18, marginTop: 34 }}>
              {[0, 1, 2, 3, 4].map((point) => (
                <span
                  key={point}
                  className="bg-correct"
                  style={{
                    width: 54,
                    height: 54,
                    transform: `scale(${ramp(frame, score + point * 6, 22)})`,
                  }}
                />
              ))}
            </div>
          </div>
        ) : null}
      </div>
      <Cursor
        clicks={[wrong, right]}
        path={[
          [at(1), 1500, 940],
          [wrong - 6, 760, 668],
          [retry, 760, 668],
          [right - 8, 640, 560],
          [score, 640, 560],
          [score + 40, 1500, 1120],
        ]}
      />
    </AbsoluteFill>
  )
}
