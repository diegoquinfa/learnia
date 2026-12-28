import { renderToStaticMarkup } from 'react-dom/server'
import { expect, it } from 'vitest'
import { AttributionLine } from './attribution-line'

it('links to the site it names, even when the address omits the slashes', () => {
  const html = renderToStaticMarkup(
    <AttributionLine attribution={{ homepage: 'https:site.example' }} />,
  )
  expect(html).toContain('href="https://site.example/"')
})
