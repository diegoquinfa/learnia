import { packageMetadataSchema } from '@learnia/domain'
import { m } from '@learnia/i18n/messages'
import { useState } from 'react'
import { z } from 'zod'
import type { Attribution } from '#/features/learning/api/courses.queries'
import { cn } from '#/shared/lib/utils'
import { Button } from '#/shared/ui/button'
import { Dialog, DialogClose, DialogContent, DialogFooter, DialogTrigger } from '#/shared/ui/dialog'
import { InlineError } from '#/shared/ui/feedback'
import { focusInvalid, focusStatic } from '#/shared/ui/focus'
import { submitThenChange, useAppForm } from '#/shared/ui/form'
import { exportPackage, type PackageKind } from '../api/packages.queries'
import { openPackage, type PackageNotes as Notes } from '../lib/package-file'
import { PackageNotes } from './package-notes'

type Props = {
  kind: PackageKind
  id: string
  /** Of an imported course or program: kept in the file unless the author writes others. */
  attribution: Attribution | null
  /** AI drafts waiting for review. */
  drafts: number
  /** A program can hold courses of other authors. */
  allowed?: boolean
  className?: string
}

export function ExportSection({ className, allowed = true, ...props }: Props) {
  const [open, setOpen] = useState(false)
  const title = props.kind === 'course' ? m.packages_export_course() : m.packages_export_program()
  return (
    <section className={cn('flex flex-col items-start gap-4 border-t border-line pt-8', className)}>
      <h2 className="type-heading-sm">{title}</h2>
      <p className="max-w-prose text-sm text-muted-foreground">{m.packages_export_body()}</p>
      {allowed ? (
        <Dialog open={open} onOpenChange={setOpen}>
          <DialogTrigger asChild>
            <Button variant="outline">{title}</Button>
          </DialogTrigger>
          <DialogContent
            title={title}
            description={<span className="text-ink">{m.packages_export_answers()}</span>}
          >
            <ExportForm {...props} />
          </DialogContent>
        </Dialog>
      ) : (
        <p className="text-sm text-soft">{m.packages_export_program_rule()}</p>
      )}
    </section>
  )
}

const label = z.string().max(200, { error: () => m.studio_error_too_long({ max: 200 }) })
const exportSchema = z.object({
  includeAiNotes: z.boolean(),
  credit: label,
  license: label,
  release: label,
  homepage: z
    .string()
    .trim()
    .refine((url) => !url || packageMetadataSchema.shape.homepage.safeParse(url).success, {
      error: () => m.packages_error_homepage(),
    }),
})

const kept = (value?: string) => (value ? m.packages_field_kept({ value }) : undefined)

function save({ text, filename }: { text: string; filename: string }) {
  const url = URL.createObjectURL(new Blob([text], { type: 'application/json' }))
  Object.assign(document.createElement('a'), { href: url, download: filename }).click()
  // Some browsers read the file after the click returns.
  setTimeout(() => URL.revokeObjectURL(url), 60_000)
}

function ExportForm({ kind, id, attribution, drafts }: Omit<Props, 'className' | 'allowed'>) {
  const [error, setError] = useState<unknown>()
  const [saved, setSaved] = useState<{ filename: string; notes?: Notes }>()
  const form = useAppForm({
    defaultValues: { includeAiNotes: false, credit: '', license: '', release: '', homepage: '' },
    validationLogic: submitThenChange,
    validators: { onDynamic: exportSchema },
    onSubmitInvalid: () => focusInvalid(document.querySelector('[role=dialog]')),
    onSubmit: async ({ value: { includeAiNotes, ...fields } }) => {
      setError(undefined)
      const filled = Object.entries(fields)
        .map(([name, value]) => [name, value.trim()])
        .filter(([, value]) => value)
      try {
        const file = await exportPackage(kind, id, {
          includeAiNotes,
          metadata: Object.fromEntries(filled),
        })
        save(file)
        setSaved({ filename: file.filename, notes: openPackage(file.text)?.notes })
      } catch (caught) {
        setError(caught)
      }
    },
  })
  if (saved) {
    return (
      <>
        {/* The submit button is gone, so the result takes the focus and is read aloud. */}
        <div ref={focusStatic} className="flex flex-col gap-2 focus:outline-none">
          <p className="wrap-anywhere">{m.packages_downloaded({ filename: saved.filename })}</p>
          <p className="text-sm text-muted-foreground">{m.packages_downloaded_body()}</p>
        </div>
        {saved.notes ? <PackageNotes notes={saved.notes} /> : null}
        <DialogFooter>
          <DialogClose asChild>
            <Button>{m.common_close()}</Button>
          </DialogClose>
        </DialogFooter>
      </>
    )
  }
  return (
    <form
      method="post"
      noValidate
      className="flex flex-col gap-6"
      onSubmit={(event) => {
        event.preventDefault()
        void form.handleSubmit()
      }}
    >
      <p className="text-sm text-muted-foreground">
        {drafts > 0
          ? m.packages_export_drafts_count({ count: drafts })
          : m.packages_export_drafts()}
      </p>
      <form.AppField name="includeAiNotes">
        {(field) => (
          <label className="flex min-h-11 cursor-pointer items-center gap-3 text-sm text-soft">
            <input
              type="checkbox"
              className="size-4 shrink-0 accent-ink"
              checked={field.state.value}
              onChange={(event) => field.handleChange(event.target.checked)}
            />
            {m.packages_export_ai_notes()}
          </label>
        )}
      </form.AppField>
      <fieldset className="grid gap-5 sm:grid-cols-2">
        <legend className="mb-4 text-sm text-soft">{m.packages_export_details()}</legend>
        <form.AppField name="credit">
          {(field) => (
            <field.TextField label={m.packages_credit()} hint={kept(attribution?.credit)} />
          )}
        </form.AppField>
        <form.AppField name="license">
          {(field) => (
            <field.TextField
              label={m.packages_license()}
              hint={kept(attribution?.license) ?? m.packages_field_license_hint()}
            />
          )}
        </form.AppField>
        <form.AppField name="release">
          {(field) => (
            <field.TextField label={m.packages_field_release()} hint={kept(attribution?.release)} />
          )}
        </form.AppField>
        <form.AppField name="homepage">
          {(field) => (
            <field.TextField
              label={m.packages_homepage()}
              hint={kept(attribution?.homepage)}
              type="url"
              placeholder="https://"
            />
          )}
        </form.AppField>
      </fieldset>
      {error ? <InlineError error={error} /> : null}
      <DialogFooter>
        <form.AppForm>
          <form.SubmitButton>{m.packages_download()}</form.SubmitButton>
        </form.AppForm>
      </DialogFooter>
    </form>
  )
}
