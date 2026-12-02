import { m } from '@learnia/i18n/messages'
import { ListTreeIcon } from 'lucide-react'
import { useState, type ReactNode } from 'react'
import { Button } from '../ui/button'
import { Sheet, SheetContent, SheetTrigger } from '../ui/dialog'

/**
 * Lesson and quiz pages: the course outline is a toggleable side panel from `lg` and a sheet below.
 * The route also needs `staticData: { reading: true }`. Key it by lesson id to close the sheet on navigation.
 */
export function ReadingLayout({
  outline,
  children,
}: {
  outline: ReactNode
  children: ReactNode
}) {
  const [panelOpen, setPanelOpen] = useState(false)
  const label = (
    <>
      <ListTreeIcon aria-hidden />
      {m.common_toggle_outline()}
    </>
  )
  return (
    <div className="flex">
      {panelOpen ? (
        <aside
          aria-label={m.common_toggle_outline()}
          className="sticky top-16 hidden h-[calc(100dvh-4rem)] w-80 shrink-0 overflow-y-auto border-r border-line p-6 lg:block"
        >
          <h2 className="sr-only">{m.common_toggle_outline()}</h2>
          {outline}
        </aside>
      ) : null}
      <div className="min-w-0 flex-1">
        <div className="container-page pt-6">
          <Button
            variant="ghost"
            size="sm"
            className="-ml-3 hidden lg:inline-flex"
            aria-expanded={panelOpen}
            onClick={() => setPanelOpen(!panelOpen)}
          >
            {label}
          </Button>
          <Sheet>
            <SheetTrigger asChild>
              <Button variant="ghost" size="sm" className="-ml-3 lg:hidden">
                {label}
              </Button>
            </SheetTrigger>
            <SheetContent side="left" title={m.common_toggle_outline()}>
              {outline}
            </SheetContent>
          </Sheet>
        </div>
        {children}
      </div>
    </div>
  )
}
