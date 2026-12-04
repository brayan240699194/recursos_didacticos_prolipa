import { useState } from 'react';
import { Download, Share, SquarePlus, X } from 'lucide-react';
import { instalar, useInstalacion } from '../../app/instalar.js';
import { Modal } from './Comunes.jsx';

const CLAVE_OCULTO = 'aa:instalar-oculto';

function PasosIOS({ abierto, onCerrar }) {
  return (
    <Modal abierto={abierto} onCerrar={onCerrar} titulo="Instalar en iPhone o iPad">
      <ol className="space-y-3 text-sm font-semibold">
        <li className="flex items-center gap-3">
          <span className="flex size-9 shrink-0 items-center justify-center rounded-xl bg-marca-50 text-marca-700">
            <Share className="size-5" aria-hidden="true" />
          </span>
          1. En Safari, toca el botón <strong>Compartir</strong> (abajo o arriba).
        </li>
        <li className="flex items-center gap-3">
          <span className="flex size-9 shrink-0 items-center justify-center rounded-xl bg-marca-50 text-marca-700">
            <SquarePlus className="size-5" aria-hidden="true" />
          </span>
          2. Elige <strong>«Agregar a inicio»</strong> y luego <strong>Agregar</strong>.
        </li>
      </ol>
      <p className="mt-4 text-xs text-suave">Aparecerá el ícono de Prolipa en tu pantalla de inicio y se abrirá como una app, también sin internet.</p>
      <button type="button" onClick={onCerrar} className="mt-5 w-full rounded-xl bg-marca-600 px-4 py-2.5 text-sm font-extrabold text-white">
        Entendido
      </button>
    </Modal>
  );
}

/** Botón «Instalar app» (barra lateral). No se muestra si ya está instalada o el navegador no lo permite. */
export default function BotonInstalar({ className = '' }) {
  const estado = useInstalacion();
  const [pasos, setPasos] = useState(false);
  if (estado !== 'disponible' && estado !== 'ios') return null;
  return (
    <>
      <button
        type="button"
        onClick={() => (estado === 'ios' ? setPasos(true) : instalar())}
        className={`flex items-center gap-2 rounded-xl bg-marca-600 px-3 py-2.5 text-sm font-extrabold text-white shadow-azul transition hover:bg-marca-700 ${className}`}
      >
        <Download className="size-4" aria-hidden="true" />
        Instalar app
      </button>
      <PasosIOS abierto={pasos} onCerrar={() => setPasos(false)} />
    </>
  );
}

/** Aviso para celulares y tabletas: invita a instalar la app (se puede cerrar y no vuelve a salir). */
export function AvisoInstalar({ className = '' }) {
  const estado = useInstalacion();
  const [pasos, setPasos] = useState(false);
  const [oculto, setOculto] = useState(() => {
    try {
      return localStorage.getItem(CLAVE_OCULTO) === '1';
    } catch {
      return false;
    }
  });
  if (oculto || (estado !== 'disponible' && estado !== 'ios')) return null;
  const cerrar = () => {
    setOculto(true);
    try {
      localStorage.setItem(CLAVE_OCULTO, '1');
    } catch {
      /* ignorar */
    }
  };
  return (
    <div className={`tarjeta flex flex-wrap items-center gap-3 p-3 ${className}`} role="region" aria-label="Instalar la app">
      <img src="icons/icon-192.png" alt="" className="size-11 shrink-0 rounded-xl" />
      <div className="min-w-0 flex-1 basis-40">
        <p className="text-sm font-black">Instala la app Prolipa</p>
        <p className="text-xs font-semibold text-suave">Ábrela desde tu pantalla de inicio y úsala sin internet.</p>
      </div>
      <div className="flex w-full items-center gap-2 min-[440px]:w-auto">
        <button
          type="button"
          onClick={() => (estado === 'ios' ? setPasos(true) : instalar())}
          className="flex flex-1 items-center justify-center gap-1.5 rounded-xl bg-marca-600 px-4 py-2 text-sm font-extrabold text-white hover:bg-marca-700"
        >
          <Download className="size-4" aria-hidden="true" />
          Instalar
        </button>
        <button type="button" onClick={cerrar} className="shrink-0 rounded-lg p-2 text-suave hover:bg-slate-100" aria-label="No mostrar más">
          <X className="size-4" />
        </button>
      </div>
      <PasosIOS abierto={pasos} onCerrar={() => setPasos(false)} />
    </div>
  );
}
