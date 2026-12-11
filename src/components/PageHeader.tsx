import type { ReactNode } from 'react'
import OfflineBanner from './OfflineBanner'

/** Banda verde manglar con la que abre cada pantalla: título, estado de red y acciones. */
export default function PageHeader({ title, children, aside }: { title: string; children?: ReactNode; aside?: ReactNode }) {
  return (
    <header className="bg-cabecera px-4 pb-4 pt-[max(14px,env(safe-area-inset-top))] text-on-cabecera lg:rounded-b-sheet lg:px-6">
      <div className="flex items-start gap-3">
        <h1 className="display text-[28px] text-balance lg:text-[34px]">{title}</h1>
        {aside && <div className="ml-auto shrink-0">{aside}</div>}
      </div>
      <div className="mt-2.5">
        <OfflineBanner />
      </div>
      {children && <div className="mt-3">{children}</div>}
    </header>
  )
}
