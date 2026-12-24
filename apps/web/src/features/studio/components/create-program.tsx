import { m } from '@learnia/i18n/messages'
import { useNavigate } from '@tanstack/react-router'
import { api } from '#/shared/api/client'
import { Button } from '#/shared/ui/button'
import { useRefresh } from '../api/courses.queries'
import { TitleDialog } from './title-dialog'

export function CreateProgram() {
  const navigate = useNavigate()
  const refresh = useRefresh()
  return (
    <TitleDialog
      trigger={<Button variant="outline">{m.programs_create()}</Button>}
      title={m.programs_create()}
      submitLabel={m.programs_create()}
      onSubmit={async (title) => {
        const program = await api.post<{ id: string }>('/programs', { title })
        await refresh()
        await navigate({
          to: '/studio/programs/$programId',
          params: { programId: program.id },
        })
      }}
    />
  )
}
