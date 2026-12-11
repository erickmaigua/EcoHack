import { X } from 'lucide-react'
import { useEffect, useRef, type ReactNode } from 'react'

interface Props {
  open: boolean
  onClose: () => void
  title: string
  children: ReactNode
  footer?: ReactNode
}

/** Hoja inferior en el teléfono y diálogo centrado en pantallas grandes. Usa <dialog> para foco y Esc. */
export default function Modal({ open, onClose, title, children, footer }: Props) {
  const ref = useRef<HTMLDialogElement>(null)

  useEffect(() => {
    const d = ref.current
    if (!d) return
    if (open && !d.open) d.showModal()
    if (!open && d.open) d.close()
  }, [open])

  return (
    <dialog
      ref={ref}
      onClose={onClose}
      onClick={(e) => e.target === ref.current && onClose()}
      aria-labelledby="modal-title"
      className="m-0 mt-auto max-h-[92dvh] w-full max-w-none rounded-t-sheet bg-fondo p-0 text-tinta sm:m-auto sm:max-w-lg sm:rounded-sheet"
    >
      {open && (
        <div className="sube flex max-h-[92dvh] flex-col">
          <div className="flex items-center gap-3 px-5 pb-2 pt-4">
            <h2 id="modal-title" className="display text-[24px]">{title}</h2>
            <button type="button" onClick={onClose} className="ml-auto grid size-11 place-items-center rounded-full text-tinta-suave hover:bg-superficie-2" aria-label="Cerrar">
              <X size={22} aria-hidden />
            </button>
          </div>
          <div className="overflow-y-auto px-5 pb-4">{children}</div>
          {footer && <div className="border-t border-linea bg-superficie px-5 py-3 pb-[max(12px,env(safe-area-inset-bottom))]">{footer}</div>}
        </div>
      )}
    </dialog>
  )
}
