# Learnia trailer

A 90-second product trailer (1920x1080, 60 fps, Spanish), drawn with React and [Remotion](https://www.remotion.dev).

```bash
pnpm install     # here: this folder has its own lockfile, outside the workspace
pnpm studio      # preview and scrub
pnpm render      # writes out/learnia-trailer.mp4
pnpm thumbnail   # writes out/thumbnail.png (1280x720, for YouTube)
```

It needs the root `pnpm install` too: colors, type scale and course reliefs come from `apps/web`.

- `src/timeline.ts` is the clock: scenes, chapters and sound cues in bars of two seconds (120 BPM). Move a scene there and the music follows.
- `scripts/music.ts` synthesizes the soundtrack from that clock. No samples, so nothing to license.
- `public/app/` holds real captures of the app, taken at 1600x900 and 2x zoom. The rest of the interface is redrawn from its components. People and study numbers are fictional.

Remotion is free for individuals and companies of up to three people; larger ones need a [license](https://www.remotion.dev/license).
