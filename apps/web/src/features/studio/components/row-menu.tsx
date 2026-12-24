import { m } from '@learnia/i18n/messages'
import { ArrowDownIcon, ArrowUpIcon, EllipsisIcon, PencilIcon, Trash2Icon } from 'lucide-react'
import { useRef, useState } from 'react'
import { Button } from '#/shared/ui/button'
import { ConfirmDialog } from '#/shared/ui/confirm-dialog'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '#/shared/ui/dropdown-menu'
import { moveButtonId } from './move-buttons'
import { TitleDialog } from './title-dialog'

const rowMenuId = (id: string) => `menu-${id}`

/** Moving a row in the DOM drops focus; this gives it back. */
export function focusMoved(id: string, step: -1 | 1) {
  const arrow = document.getElementById(moveButtonId(id, step))
  arrow?.focus()
  // Phones hide the arrows and move from the menu.
  if (document.activeElement !== arrow) document.getElementById(rowMenuId(id))?.focus()
}

/** Everything a row can do besides opening it. The arrows live here only on phones. */
export function RowMenu({
  id,
  name,
  isFirst,
  isLast,
  onMove,
  rename,
  remove,
}: {
  id: string
  name: string
  isFirst: boolean
  isLast: boolean
  onMove: (step: -1 | 1) => void
  rename?: { title: string; onSubmit: (title: string) => Promise<unknown> }
  /** `title` and `label` default to deleting the row. */
  remove: {
    label?: string
    title?: string
    description: string
    confirm: string
    onConfirm: () => Promise<unknown>
  }
}) {
  const [dialog, setDialog] = useState<'rename' | 'remove' | null>(null)
  const trigger = useRef<HTMLButtonElement>(null)
  const dialogProps = { openedFrom: trigger, onClosed: () => setDialog(null) }
  return (
    <>
      <DropdownMenu>
        <DropdownMenuTrigger asChild ref={trigger}>
          <Button id={rowMenuId(id)} variant="ghost" size="icon">
            <EllipsisIcon aria-hidden />
            <span className="sr-only">{m.studio_row_actions({ name })}</span>
          </Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent>
          <DropdownMenuItem className="sm:hidden" disabled={isFirst} onSelect={() => onMove(-1)}>
            <ArrowUpIcon aria-hidden />
            {m.studio_action_up()}
          </DropdownMenuItem>
          <DropdownMenuItem className="sm:hidden" disabled={isLast} onSelect={() => onMove(1)}>
            <ArrowDownIcon aria-hidden />
            {m.studio_action_down()}
          </DropdownMenuItem>
          {rename ? (
            <DropdownMenuItem onSelect={() => setDialog('rename')}>
              <PencilIcon aria-hidden />
              {m.studio_action_rename()}
            </DropdownMenuItem>
          ) : null}
          <DropdownMenuItem onSelect={() => setDialog('remove')}>
            <Trash2Icon aria-hidden />
            {remove.label ?? m.studio_section_delete()}
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>
      {dialog === 'rename' && rename ? (
        <TitleDialog
          {...dialogProps}
          title={rename.title}
          initial={name}
          submitLabel={m.common_save()}
          onSubmit={rename.onSubmit}
        />
      ) : null}
      {dialog === 'remove' ? (
        <ConfirmDialog
          {...dialogProps}
          destructive
          copy={{
            title: remove.title ?? m.studio_delete_named({ name }),
            description: remove.description,
            confirm: remove.confirm,
          }}
          onConfirm={remove.onConfirm}
        />
      ) : null}
    </>
  )
}
