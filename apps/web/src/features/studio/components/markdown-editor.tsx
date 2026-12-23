import { m } from '@learnia/i18n/messages'
import { useEffect, useEffectEvent, useId, useRef, useState } from 'react'
import { Textarea } from '#/shared/ui/input'
import type { createLessonEditor } from '../lib/markdown-editor'

type Editor = ReturnType<typeof createLessonEditor>

const locale = () => ({
  'common.confirm': m.studio_editor_confirm(),
  'placeholder.text': m.studio_editor_placeholder(),
  'format.bold': m.studio_editor_bold(),
  'format.italic': m.studio_editor_italic(),
  'format.strikethrough': m.studio_editor_strikethrough(),
  'format.inlineCode': m.studio_editor_inline_code(),
  'format.link': m.studio_editor_link(),
  'block.paragraph': m.studio_editor_paragraph(),
  'block.heading2': m.studio_editor_heading_2(),
  'block.heading3': m.studio_editor_heading_3(),
  'block.heading4': m.studio_editor_heading_4(),
  'block.quote': m.studio_editor_quote(),
  'block.divider': m.studio_editor_divider(),
  'block.bulletList': m.studio_editor_bullet_list(),
  'block.orderedList': m.studio_editor_ordered_list(),
  'block.taskList': m.studio_editor_task_list(),
  'block.table': m.studio_editor_table(),
  'block.codeBlock': m.studio_editor_code_block(),
  'slashMenu.textGroup': m.studio_editor_group_text(),
  'slashMenu.listGroup': m.studio_editor_group_list(),
  'slashMenu.advancedGroup': m.studio_editor_group_advanced(),
  'slashMenu.text': m.studio_editor_paragraph(),
  'slashMenu.bulletList': m.studio_editor_bullet_list(),
  'slashMenu.orderedList': m.studio_editor_ordered_list(),
  'slashMenu.taskList': m.studio_editor_task_list(),
  'slashMenu.codeBlock': m.studio_editor_code_block(),
  'blockHandle.add': m.studio_editor_add_block(),
  'link.placeholder': m.studio_editor_link_placeholder(),
  'link.copy': m.studio_editor_link_copy(),
  'link.edit': m.studio_editor_link_edit(),
  'link.remove': m.studio_editor_link_remove(),
  'code.searchLanguage': m.studio_editor_code_search(),
  'code.noResult': m.studio_editor_code_no_result(),
  'code.noLanguage': m.studio_editor_code_plain(),
  'code.copy': m.studio_editor_code_copy(),
  'table.addRow': m.studio_editor_table_add_row(),
  'table.addColumn': m.studio_editor_table_add_column(),
  'table.deleteRow': m.studio_editor_table_delete_row(),
  'table.deleteColumn': m.studio_editor_table_delete_column(),
  'table.alignLeft': m.studio_editor_table_align_left(),
  'table.alignCenter': m.studio_editor_table_align_center(),
  'table.alignRight': m.studio_editor_table_align_right(),
})

/** Visual editor over lesson Markdown; a plain textarea if it cannot load. */
export function MarkdownEditor({
  label,
  value,
  onChange,
}: {
  label: string
  value: string
  onChange: (markdown: string) => void
}) {
  const id = useId()
  const root = useRef<HTMLDivElement>(null)
  const editor = useRef<Editor>(null)
  const [status, setStatus] = useState<'loading' | 'ready' | 'failed'>('loading')

  const initialValue = useEffectEvent(() => value)
  const report = useEffectEvent((markdown: string) => onChange(markdown))

  useEffect(() => {
    const host = document.createElement('div')
    root.current!.appendChild(host)
    let cancelled = false
    // Browser only: outside the main bundle, and out of the Worker's.
    const load = import.meta.env.SSR ? null : import('../lib/markdown-editor')
    const created = Promise.resolve(load).then(async (lib) => {
      if (cancelled || !lib) return null
      const next = lib.createLessonEditor({
        root: host,
        markdown: initialValue(),
        locale: locale(),
        ariaLabelledBy: `${id}-label`,
        attributes: {
          'aria-describedby': `${id}-hint`,
          class: 'prose prose-learnia md:prose-lg max-w-prose',
        },
        onChange: report,
      })
      await next.create()
      return next
    })
    void created.then(
      (next) => {
        if (cancelled || !next) return
        editor.current = next
        setStatus('ready')
      },
      () => {
        if (!cancelled) setStatus('failed')
      },
    )
    return () => {
      cancelled = true
      editor.current = null
      // A load that failed was already handled: the textarea is showing.
      void created
        .then((next) => next?.destroy())
        .catch(() => {})
        .finally(() => host.remove())
    }
  }, [id])

  useEffect(() => {
    if (status === 'ready') editor.current?.replace(value)
  }, [value, status])

  return (
    <div className="flex flex-col gap-2">
      <span id={`${id}-label`} className="label-mono text-muted-foreground">
        {label}
      </span>
      {status === 'failed' ? (
        <Textarea
          aria-labelledby={`${id}-label`}
          className="min-h-96 font-mono text-sm"
          value={value}
          onChange={(event) => onChange(event.target.value)}
        />
      ) : (
        <>
          {status === 'loading' ? (
            <div aria-busy className="min-h-96 animate-pulse bg-surface">
              <span className="sr-only">{m.studio_editor_loading()}</span>
            </div>
          ) : null}
          {/* The editor's own menus sit inside the lesson form: they must not submit it. */}
          {/* oxlint-disable-next-line jsx-a11y/no-static-element-interactions, jsx-a11y/click-events-have-key-events */}
          <div
            ref={root}
            className="lesson-editor"
            onClick={(event) => {
              if ((event.target as Element).closest('button')) event.preventDefault()
            }}
            onKeyDown={(event) => {
              if (event.key === 'Enter' && event.target instanceof HTMLInputElement) {
                event.preventDefault()
              }
            }}
          />
          <p id={`${id}-hint`} className="text-sm text-muted-foreground">
            {m.studio_editor_hint()}
          </p>
        </>
      )}
    </div>
  )
}
