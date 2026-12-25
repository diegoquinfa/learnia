import { readFileSync } from 'node:fs'
import { expect, it } from 'vitest'
import config from './cloudflare.config'

const envIn = (mode: string) => config({ mode, isPreview: false }).worker.env
const { scripts } = JSON.parse(readFileSync(new URL('package.json', import.meta.url), 'utf8')) as {
  scripts: Record<string, string>
}

it('develops and previews on the database that `pnpm dev` migrates, never the deployed one', () => {
  const local = JSON.stringify(envIn('development').DB)
  const migrated = scripts.dev?.match(/migrations apply (\S+) --local/)?.[1]
  expect(local).toContain(migrated)
  expect(JSON.stringify(envIn('production').DB)).not.toContain(migrated)
  expect(scripts.preview).toContain('vite build --mode development')
})

it('reads the optional trusted origins locally, without requiring them to deploy', () => {
  expect(envIn('development').BETTER_AUTH_TRUSTED_ORIGINS).toBeTruthy()
  expect(envIn('production').BETTER_AUTH_TRUSTED_ORIGINS).toBeFalsy()
})
