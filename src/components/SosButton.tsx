/** Botón flotante rojo para pedir ayuda. Abre AlertModal. */
export default function SosButton({ onClick }: { onClick: () => void }) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-label="Pedir ayuda: enviar alerta SOS"
      className="fixed bottom-[calc(84px+env(safe-area-inset-bottom))] right-4 z-30 grid size-16 place-items-center rounded-full border-[3px] border-fondo bg-senal text-white outline-2 outline-senal transition active:scale-95 lg:bottom-6 lg:right-6"
    >
      <span className="display-tight text-[17px]">SOS</span>
    </button>
  )
}
