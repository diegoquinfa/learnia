import { AbsoluteFill } from 'remotion'
import { headline } from './kit'
import { Wall, wallTransform } from './scenes/hook'

/** The hook in one image, readable at the size of a phone list. */
export function Thumbnail() {
  return (
    <AbsoluteFill className="bg-canvas font-sans text-ink">
      <AbsoluteFill style={{ transform: 'rotate(-4deg)' }}>
        <div
          style={{
            position: 'absolute',
            transformOrigin: '0 0',
            transform: wallTransform(1.5, 1500, 440),
          }}
        >
          <Wall dim={0.35} />
        </div>
      </AbsoluteFill>
      <div
        className="bg-canvas"
        style={{
          ...headline,
          position: 'absolute',
          left: 0,
          top: 0,
          bottom: 0,
          width: 1090,
          padding: '120px 0 0 90px',
          fontSize: 196,
          lineHeight: 0.98,
          letterSpacing: '-0.055em',
        }}
      >
        <div>48 cursos</div>
        <div>guardados.</div>
        <div className="text-signal" style={{ marginTop: 40 }}>
          Terminaste
        </div>
        <div className="text-signal">uno.</div>
      </div>
    </AbsoluteFill>
  )
}
