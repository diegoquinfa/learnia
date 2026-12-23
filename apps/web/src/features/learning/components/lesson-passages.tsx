import type { LessonProjection, TutorFocus } from '@learnia/domain'
import { m } from '@learnia/i18n/messages'
import { SparklesIcon } from 'lucide-react'
import { useEffect, useEffectEvent, useLayoutEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { cn } from '#/shared/lib/utils'
import { Button } from '#/shared/ui/button'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '#/shared/ui/dropdown-menu'
import { Markdown } from '#/shared/ui/markdown'
import { useLessonSelection, type PassageMap } from '../hooks/use-lesson-selection'
import {
  alignPassages,
  locateSource,
  offeredSections,
  readRendered,
  viewportFocus,
} from '../lib/lesson-selection'
import { PASSAGE_ACTIONS, PassageToolbar, type PassageAction } from './lesson-passages-toolbar'

export type { PassageAction }

export type LessonPassagesProps = {
  markdown: string
  projection: LessonProjection
  /** In-app AI is configured; reading, copying and notes work either way. */
  available: boolean
  onAction: (action: PassageAction, focus: TutorFocus) => void
  onNote: (quote: string) => void
  /**
   * A source to show, compared by value; stale or unmappable ones never move the page.
   * Pass undefined between two jumps to the same passage.
   */
  source?: TutorFocus
  onReturn: () => void
  /** The section at the reading position, reported when it changes. No network. */
  onViewport: (focus: TutorFocus | undefined) => void
}

const CONTROL = 'data-passage-control'
// Below the sticky top bar: the line a reader is at.
const READING_LINE = 120

type Control = { host: Element; section: number; heading: string }

/** Lesson Markdown with passage actions, section controls and source navigation. */
export function LessonPassages({
  markdown,
  projection,
  available,
  onAction,
  onNote,
  source,
  onReturn,
  onViewport,
}: LessonPassagesProps) {
  const wrapRef = useRef<HTMLDivElement>(null)
  const mapRef = useRef<PassageMap | null>(null)
  const [located, setLocated] = useState<PassageMap['located']>(null)
  const [controls, setControls] = useState<Control[]>([])
  const { pick, clear } = useLessonSelection(projection, mapRef, wrapRef)
  const viewportRef = useRef<string | undefined>(undefined)

  const report = useEffectEvent(() => {
    const map = mapRef.current
    if (!map) return
    const index = map.elements.findLastIndex(
      (element) => element.getBoundingClientRect().top <= READING_LINE,
    )
    const focus = viewportFocus(projection, map.located, index < 0 ? undefined : index)
    const key = focus && `${focus.revision}:${focus.section}`
    if (key === viewportRef.current) return
    viewportRef.current = key
    onViewport(focus)
  })

  // Maps the rendered children to the projection once Streamdown commits them.
  const remap = useEffectEvent(() => {
    const root = wrapRef.current?.firstElementChild
    if (!root) return undefined
    const elements = Array.from(root.children).filter((element) => !element.hasAttribute(CONTROL))
    const rendered = readRendered(elements)
    const map = { root, elements, rendered, located: alignPassages(projection, rendered) }
    mapRef.current = map
    setLocated(map.located)
    clear()
    // Hosts sit before their heading so the floated control shares its first line.
    const hosts = offeredSections(projection, map.located).map(({ index, section, heading }) => {
      const host = document.createElement('div')
      host.setAttribute(CONTROL, '')
      host.className = 'contents'
      // insertBefore: the Workers types shadow Element.before with HTMLRewriter's.
      root.insertBefore(host, elements[index]!)
      return { host, section, heading }
    })
    setControls(hosts)
    viewportRef.current = undefined
    report()
    return () => {
      for (const { host } of hosts) host.remove()
      mapRef.current = null
    }
  })
  // Keyed by revision, so a projection rebuilt with the same content keeps the map.
  useLayoutEffect(() => remap(), [markdown, projection.revision])

  useEffect(() => {
    let frame = 0
    const scroll = () => {
      cancelAnimationFrame(frame)
      frame = requestAnimationFrame(report)
    }
    window.addEventListener('scroll', scroll, { passive: true })
    return () => {
      cancelAnimationFrame(frame)
      window.removeEventListener('scroll', scroll)
    }
  }, [])

  const target = source ? locateSource(projection, located, source) : null
  // By value: re-rendering with an equal source never scrolls the page again.
  const sourceKey = source && JSON.stringify(source)

  // Highlights and focuses the verified passage; nothing moves for a stale source.
  useEffect(() => {
    const element = target === null ? undefined : mapRef.current?.elements[target]
    if (!element) return
    const focusable = !element.hasAttribute('tabindex')
    if (focusable) element.setAttribute('tabindex', '-1')
    element.setAttribute('data-passage', 'source')
    const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches
    ;(element as HTMLElement).focus({ preventScroll: true })
    element.scrollIntoView({ block: 'center', behavior: reduce ? 'auto' : 'smooth' })
    return () => {
      element.removeAttribute('data-passage')
      if (focusable) element.removeAttribute('tabindex')
    }
  }, [target, sourceKey])

  const act = (action: PassageAction, focus: TutorFocus) => {
    clear()
    onAction(action, focus)
  }

  return (
    <div
      ref={wrapRef}
      className={cn(
        'relative',
        '[&_[data-passage=source]]:underline [&_[data-passage=source]]:decoration-signal [&_[data-passage=source]]:underline-offset-4 [&_[data-passage=source]]:outline-none',
      )}
    >
      <Markdown>{markdown}</Markdown>
      {available
        ? controls.map(({ host, section, heading }) =>
            createPortal(
              <DropdownMenu>
                <DropdownMenuTrigger asChild>
                  <Button
                    variant="ghost"
                    size="icon"
                    className="float-right ml-3 size-9"
                    aria-label={m.learning_passage_section_actions({ heading })}
                  >
                    <SparklesIcon aria-hidden />
                  </Button>
                </DropdownMenuTrigger>
                <DropdownMenuContent align="end">
                  {PASSAGE_ACTIONS.map(([action, label]) => (
                    <DropdownMenuItem
                      key={action}
                      onSelect={() =>
                        act(action, { kind: 'section', revision: projection.revision, section })
                      }
                    >
                      {label()}
                    </DropdownMenuItem>
                  ))}
                </DropdownMenuContent>
              </DropdownMenu>,
              host,
              String(section),
            ),
          )
        : null}
      {pick ? (
        <PassageToolbar
          pick={pick}
          projection={projection}
          available={available}
          onAction={act}
          onNote={(quote) => {
            clear()
            onNote(quote)
          }}
        />
      ) : null}
      {source ? (
        <div className="sticky bottom-28 z-10 mt-8 flex flex-wrap items-center justify-between gap-3 border border-line bg-raised px-4 py-3 xl:bottom-6">
          <p role="status" className="text-sm text-soft">
            {target === null ? m.learning_passage_stale() : m.learning_passage_source()}
          </p>
          <Button variant="outline" size="sm" onClick={onReturn}>
            {m.learning_passage_return()}
          </Button>
        </div>
      ) : null}
    </div>
  )
}
