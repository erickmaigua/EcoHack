import { LocateFixed } from 'lucide-react';

export function LocateButton({ onClick, busy }: { onClick: () => void; busy: boolean }) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={busy}
      aria-label="Centrar el mapa en mi ubicación actual"
      className="absolute top-3 right-3 z-[500] inline-flex min-h-11 items-center gap-2 rounded-full bg-superficie px-3.5 py-2 text-[14px] font-bold text-tinta shadow-md ring-1 ring-linea hover:bg-superficie-2 disabled:opacity-70"
    >
      <LocateFixed size={18} aria-hidden className="text-principal" />
      <span>{busy ? 'Ubicando…' : 'Dónde estoy'}</span>
    </button>
  );
}

/** Logotipo exigido por MapTiler en su plan gratuito. */
export function MapTilerLogo({ className = 'bottom-2' }: { className?: string }) {
  return (
    <a
      href="https://www.maptiler.com"
      target="_blank"
      rel="noreferrer"
      // z bajo: por encima del mapa y por debajo de la ficha de detalle.
      className={`absolute left-2 z-[5] ${className}`}
    >
      <img src="https://api.maptiler.com/resources/logo.svg" alt="MapTiler" className="h-5 w-auto" />
    </a>
  );
}

