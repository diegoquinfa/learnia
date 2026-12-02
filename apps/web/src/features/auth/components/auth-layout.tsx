import type { ReactNode } from 'react'
import { Lockup } from '#/shared/layout/lockup'

/** Signed-out pages: the statement on the left, the panel on the right. */
export function AuthLayout({
  title,
  intro,
  children,
}: {
  title: ReactNode
  intro?: ReactNode
  children: ReactNode
}) {
  return (
    <main className="grid min-h-dvh max-lg:grid-rows-[auto_1fr] lg:grid-cols-12">
      <div className="flex flex-col gap-12 px-5 pt-8 pb-10 md:px-12 lg:col-span-7 lg:justify-between lg:py-12 xl:px-20">
        <Lockup />
        <div className="flex flex-col gap-5">
          <h1 className="type-title max-w-[14ch]">{title}</h1>
          {intro ? (
            <p className="max-w-[45ch] text-base text-muted-foreground">{intro}</p>
          ) : null}
        </div>
      </div>
      <div className="flex flex-col border-line bg-raised px-5 py-10 max-lg:border-t md:px-12 lg:col-span-5 lg:justify-center lg:border-l">
        <div className="w-full max-w-md">{children}</div>
      </div>
    </main>
  )
}
