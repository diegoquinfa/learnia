import { ERROR_CODES } from '@learnia/domain'
import { m } from '@learnia/i18n/messages'
import { useMutation } from '@tanstack/react-query'
import { useNavigate } from '@tanstack/react-router'
import { useRef } from 'react'
import { ApiError } from '#/shared/api/client'
import { Button } from '#/shared/ui/button'
import { EmptyState, InlineError } from '#/shared/ui/feedback'
import { PageHeader } from '#/shared/ui/page'
import { useRefresh } from '../api/courses.queries'
import { installPackage, previewPackage, readPackageFile } from '../api/packages.queries'
import { openPackage } from '../lib/package-file'
import { PackagePreview } from './package-preview'

/** These answers ask for a new preview; sending the same install again would fail the same way. */
const needsPreview = (error: unknown) =>
  error instanceof ApiError &&
  (error.code === ERROR_CODES.COURSE_PACKAGE_CHANGED ||
    error.code === ERROR_CODES.COURSE_PACKAGE_DUPLICATE ||
    error.code === ERROR_CODES.COURSE_PACKAGE_INSTALL_CONFLICT)

/** A file, then what it holds, then a course or program of the user's own. */
export function ImportPackage() {
  const navigate = useNavigate()
  const refresh = useRefresh()
  const input = useRef<HTMLInputElement>(null)

  const read = useMutation({
    networkMode: 'always',
    mutationFn: async (source: File | string) => {
      const text = typeof source === 'string' ? source : await readPackageFile(source)
      const preview = await previewPackage(text)
      const opened = openPackage(text)
      // The API just accepted this same text with this same reader.
      if (!opened) throw new ApiError(ERROR_CODES.COURSE_PACKAGE_UNREADABLE, 422)
      return { text, preview, ...opened, installId: crypto.randomUUID() }
    },
  })
  const install = useMutation({
    networkMode: 'always',
    mutationFn: async (file: NonNullable<typeof read.data>) => {
      const installed = await installPackage(file.text, file.preview, file.installId)
      // The new course must be there even if refreshing the lists fails.
      await refresh().catch(() => {})
      return installed
    },
    onSuccess: (installed) =>
      installed.kind === 'course'
        ? navigate({ to: '/courses/$courseId', params: { courseId: installed.courseId } })
        : navigate({
            to: '/programs/$programId/edit',
            params: { programId: installed.programId },
          }),
  })
  const open = (source: File | string) => {
    install.reset()
    read.mutate(source)
  }
  const choose = () => input.current?.click()

  const file = read.data
  const busy = install.isPending || install.isSuccess
  return (
    <>
      <input
        ref={input}
        type="file"
        accept=".json,application/json"
        hidden
        aria-label={m.packages_choose_file()}
        onChange={(event) => {
          const [chosen] = event.target.files ?? []
          // Choosing the same file again must also count as a change.
          event.target.value = ''
          if (chosen) open(chosen)
        }}
      />
      {file ? (
        <PackagePreview
          key={file.installId}
          {...file}
          actions={
            <>
              {install.isError ? (
                <InlineError
                  error={install.error}
                  onRetry={() =>
                    needsPreview(install.error) ? open(file.text) : install.mutate(file)
                  }
                />
              ) : null}
              <div className="flex flex-wrap gap-3">
                <Button
                  aria-disabled={busy}
                  aria-busy={busy}
                  onClick={() => {
                    if (!busy) install.mutate(file)
                  }}
                >
                  {busy
                    ? m.packages_installing()
                    : file.preview.duplicate
                      ? m.packages_install_copy()
                      : file.preview.kind === 'course'
                        ? m.packages_install_course()
                        : m.packages_install_program()}
                </Button>
                <Button variant="outline" disabled={busy} onClick={choose}>
                  {m.packages_choose_other()}
                </Button>
              </div>
            </>
          }
        />
      ) : (
        <>
          <PageHeader title={m.packages_import_title()} />
          <EmptyState
            title={m.packages_import_choose_title()}
            action={
              <>
                {read.isError ? <InlineError error={read.error} /> : null}
                <Button aria-disabled={read.isPending} aria-busy={read.isPending} onClick={choose}>
                  {read.isPending ? m.packages_reading() : m.packages_choose_file()}
                </Button>
              </>
            }
          >
            {m.packages_import_choose_body()}
          </EmptyState>
        </>
      )}
    </>
  )
}
