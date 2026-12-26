import { Composition, registerRoot, Still } from 'remotion'
import './styles.css'
import { DURATION, FPS } from './timeline'
import { Thumbnail } from './thumbnail'
import { Trailer } from './trailer'

registerRoot(() => (
  <>
    <Composition
      id="Trailer"
      component={Trailer}
      durationInFrames={DURATION}
      fps={FPS}
      width={1920}
      height={1080}
      calculateMetadata={async () => {
        // Every frame must be drawn with the app's fonts, never with a fallback.
        await Promise.all(
          ['500 20px "Geist Variable"', '400 20px "Geist Mono Variable"'].map((font) =>
            document.fonts.load(font),
          ),
        )
        return {}
      }}
    />
    <Still id="Thumbnail" component={Thumbnail} width={1920} height={1080} />
  </>
))
