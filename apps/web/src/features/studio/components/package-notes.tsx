import { m } from '@learnia/i18n/messages'
import type { PackageNotes as Notes } from '../lib/package-file'

/** What may surprise whoever installs a file. Empty when there is nothing to say. */
export function PackageNotes({ notes, hasAiNotes }: { notes: Notes; hasAiNotes?: boolean }) {
  const rows = [
    [m.packages_note_empty(), notes.emptyLessons],
    [m.packages_note_ai(), hasAiNotes && m.packages_note_ai_value()],
    [m.packages_note_images(), notes.imageHosts.join(', ')],
    [m.packages_note_links(), notes.linkHosts.join(', ')],
    [m.packages_note_local(), notes.localLinks],
  ] as const
  const shown = rows.filter(([, value]) => value)
  if (shown.length === 0) return null
  return (
    <dl className="divide-y divide-line border-y border-line text-sm">
      {shown.map(([label, value]) => (
        <div key={label} className="grid gap-x-6 gap-y-1 py-3 sm:grid-cols-[14rem_minmax(0,1fr)]">
          <dt className="text-muted-foreground">{label}</dt>
          <dd className="max-h-40 overflow-y-auto wrap-anywhere text-soft">{value}</dd>
        </div>
      ))}
    </dl>
  )
}
