// @vitest-environment jsdom
import { act } from 'react'
import { createRoot } from 'react-dom/client'
import { expect, it, vi } from 'vitest'
import { Markdown } from './markdown'

vi.stubGlobal('IS_REACT_ACT_ENVIRONMENT', true)

it('loads only the image the learner asks for, and asks again when it changes', async () => {
  const host = document.body.appendChild(document.createElement('div'))
  const root = createRoot(host)
  const show = (source: string) => act(async () => root.render(<Markdown>{source}</Markdown>))
  await show('![One](https://a.com/1.png)\n\n![Two](https://b.com/2.png)')
  expect(host.querySelector('img')).toBeNull()

  await act(async () => host.querySelector('button')!.click())
  const images = host.querySelectorAll('img')
  expect(images).toHaveLength(1)
  expect(images[0]!.src).toBe('https://a.com/1.png')
  expect(images[0]!.getAttribute('referrerpolicy')).toBe('no-referrer')
  // The button is gone: the keyboard stays where it was.
  expect(document.activeElement).toBe(images[0])
  expect(host.querySelector('button')!.getAttribute('aria-label')).toContain('b.com')

  await show('![One](https://c.com/1.png)')
  expect(host.querySelector('img')).toBeNull()
  await act(async () => root.unmount())
})
