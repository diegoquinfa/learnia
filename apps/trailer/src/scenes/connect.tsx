import { AbsoluteFill, Easing, useCurrentFrame } from 'remotion'
import { headline, keys, mix, ramp, Surface, Typed, Words } from '../kit'
import { CUES } from '../timeline'

const { type, tools, answer } = CUES.connect
const TOOLS = ['get_my_progress', 'get_next_lesson', 'get_lesson_content']
const ANSWER =
  'Vas 6 de 12 en Fotografía nocturna. Hoy toca «Cuando las estrellas giran». ¿Empezamos?'

export function Connect() {
  const frame = useCurrentFrame()
  const shown = Math.floor(keys(frame, [answer, answer + 90], [0, ANSWER.length], Easing.linear))
  return (
    <AbsoluteFill>
      <div style={{ position: 'absolute', left: 110, top: 300 }}>
        <Words text="¿Ya usas una IA?" start={6} style={headline} />
        <Words text="Conéctala." start={26} className="text-signal" style={headline} />
        <p
          className="text-soft"
          style={{
            fontSize: 36,
            lineHeight: 1.4,
            letterSpacing: '-0.02em',
            marginTop: 40,
            width: 640,
            opacity: ramp(frame, tools, 30),
          }}
        >
          Estudia y crea cursos desde Claude, Gemini o cualquier asistente compatible con MCP.
        </p>
        <div
          className="label-hud text-muted-foreground"
          style={{ marginTop: 40, opacity: ramp(frame, answer, 30) }}
        >
          15 herramientas <span className="text-faint">/</span> OAuth 2.1
        </div>
      </div>
      <Surface
        width={900}
        height={800}
        zoom={2}
        tilt={[2, mix(-22, -7, ramp(frame, 0, 200))]}
        className="bg-raised"
        style={{ left: 910, top: 150, opacity: ramp(frame, 0, 30) }}
      >
        <div className="flex h-full flex-col p-6">
          <span className="label-mono pb-5 text-muted-foreground">Tu asistente</span>
          <div className="self-end bg-surface px-4 py-3 text-lg">
            <Typed
              text="¿Qué me toca estudiar hoy?"
              from={type[0]}
              to={type[1]}
              caret={frame < tools}
            />
          </div>
          <div className="flex flex-col gap-2 pt-6 font-mono text-sm">
            {TOOLS.map((tool, index) => {
              const start = tools + index * 15
              const done = frame > start + 22
              return (
                <div
                  key={tool}
                  className="flex items-center gap-3 border border-line px-3 py-2"
                  style={{
                    opacity: ramp(frame, start, 14),
                    transform: `translateX(${(1 - ramp(frame, start, 26)) * -30}px)`,
                  }}
                >
                  <span className={done ? 'text-correct' : 'text-signal'}>{done ? '✓' : '·'}</span>
                  <span className="text-muted-foreground">learnia</span>
                  {tool}
                </div>
              )
            })}
          </div>
          <p className="pt-6 text-xl leading-snug">{ANSWER.slice(0, shown)}</p>
        </div>
      </Surface>
    </AbsoluteFill>
  )
}
