import path from 'node:path'
import { Config } from '@remotion/cli/config'
import { enableTailwind } from '@remotion/tailwind-v4'

Config.setVideoImageFormat('jpeg')
Config.setJpegQuality(95)
Config.setCrf(16)
Config.setOverwriteOutput(true)
Config.overrideBundlerConfig((config) => {
  const tailwind = enableTailwind(config)
  return {
    ...tailwind,
    resolve: {
      ...tailwind.resolve,
      // The web app's own alias: the rings and cover colors come from there.
      alias: { ...tailwind.resolve?.alias, '#': path.resolve('../web/src') },
    },
  }
})
