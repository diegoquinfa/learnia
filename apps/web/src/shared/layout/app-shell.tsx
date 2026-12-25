import { m } from '@learnia/i18n/messages'
import { useMatches } from '@tanstack/react-router'
import { useEffect, useState, type ReactNode } from 'react'
import type { Me } from '../auth/session'
import { TooltipProvider } from '../ui/tooltip'
import { BottomBar } from './bottom-bar'
import { Rail } from './rail'
import { TopBar } from './top-bar'

export function AppShell({ me, children }: { me: Me; children: ReactNode }) {
  const reading = useMatches({
    select: (matches) => matches.some((match) => match.staticData.reading),
  })
  // One choice per mode, so leaving a lesson restores the rail.
  const [rail, setRail] = useState({ normal: true, reading: false })
  const mode = reading ? 'reading' : 'normal'

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      // The lesson editor takes Ctrl+B for bold.
      if (event.defaultPrevented) return
      if (!(event.ctrlKey || event.metaKey) || event.key.toLowerCase() !== 'b') return
      event.preventDefault()
      setRail((state) => ({ ...state, [mode]: !state[mode] }))
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [mode])

  return (
    <TooltipProvider delayDuration={200}>
      <a
        href="#content"
        className="sr-only z-50 bg-ink px-4 py-3 text-sm text-canvas focus:not-sr-only focus:fixed focus:top-2 focus:left-2"
      >
        {m.common_skip_to_content()}
      </a>
      <div className="flex min-h-dvh">
        <Rail me={me} open={rail[mode]} />
        <div className="flex min-w-0 flex-1 flex-col">
          <TopBar
            me={me}
            railOpen={rail[mode]}
            onToggleRail={() =>
              setRail((state) => ({ ...state, [mode]: !state[mode] }))
            }
          />
          <main
            id="content"
            tabIndex={-1}
            className="flex-1 pb-32 focus:outline-none xl:pb-16"
          >
            {children}
          </main>
        </div>
      </div>
      <BottomBar me={me} />
    </TooltipProvider>
  )
}
