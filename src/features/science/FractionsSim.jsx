import { useState } from 'react';
import Boton from '../../ui/componentes/Boton.jsx';
import { AvanceAuto } from '../games/comun.jsx';
import { Retroalimentacion } from '../../ui/componentes/Comunes.jsx';
import { sonar } from '../../ui/sonido.js';

// Fracciones: tocar partes de una pizza (círculo) o una barra para representar n/d.
function sector(cx, cy, r, a0, a1) {
  const p = (a) => [cx + r * Math.cos(a), cy + r * Math.sin(a)];
  const [x0, y0] = p(a0);
  const [x1, y1] = p(a1);
  return `M ${cx} ${cy} L ${x0} ${y0} A ${r} ${r} 0 ${a1 - a0 > Math.PI ? 1 : 0} 1 ${x1} ${y1} Z`;
}

function Figura({ forma, partes, pintadas, alternar }) {
  if (forma === 'barra')
    return (
      <svg viewBox={`0 0 ${partes * 60 + 8} 88`} className="mx-auto h-auto w-full max-w-md" role="group" aria-label={`Barra dividida en ${partes} partes`}>
        {Array.from({ length: partes }, (_, i) => (
          <rect
            key={i}
            x={4 + i * 60}
            y="4"
            width="60"
            height="80"
            rx="6"
            fill={pintadas.includes(i) ? '#a78bfa' : '#fff'}
            stroke="#5b21b6"
            strokeWidth="3"
            role="button"
            tabIndex={0}
            aria-pressed={pintadas.includes(i)}
            aria-label={`Parte ${i + 1}`}
            onClick={() => alternar(i)}
            onKeyDown={(e) => e.key === 'Enter' && alternar(i)}
            style={{ cursor: 'pointer', transition: 'fill .15s' }}
          />
        ))}
      </svg>
    );
  return (
    <svg viewBox="0 0 220 220" className="mx-auto h-auto w-full max-w-[260px]" role="group" aria-label={`Pizza dividida en ${partes} partes`}>
      <circle cx="110" cy="110" r="104" fill="#d97706" />
      {Array.from({ length: partes }, (_, i) => {
        const a0 = -Math.PI / 2 + (i * 2 * Math.PI) / partes;
        const a1 = a0 + (2 * Math.PI) / partes;
        return (
          <path
            key={i}
            d={partes === 1 ? 'M 110 14 A 96 96 0 1 1 109.9 14 Z' : sector(110, 110, 96, a0, a1)}
            fill={pintadas.includes(i) ? '#ef4444' : '#fde68a'}
            stroke="#92400e"
            strokeWidth="3"
            role="button"
            tabIndex={0}
            aria-pressed={pintadas.includes(i)}
            aria-label={`Porción ${i + 1}`}
            onClick={() => alternar(i)}
            onKeyDown={(e) => e.key === 'Enter' && alternar(i)}
            style={{ cursor: 'pointer', transition: 'fill .15s' }}
          />
        );
      })}
    </svg>
  );
}

export default function FractionsSim({ config, onLogro }) {
  const retos = config.retos || [{ numerador: 1, denominador: 2, forma: 'pizza' }];
  const [i, setI] = useState(0);
  const [pintadas, setPintadas] = useState([]);
  const [verificado, setVerificado] = useState(null);
  const [aciertos, setAciertos] = useState(0);
  const reto = retos[i];

  const alternar = (k) => {
    if (verificado === 'ok') return;
    sonar('click');
    setVerificado(null);
    setPintadas((p) => (p.includes(k) ? p.filter((x) => x !== k) : [...p, k]));
  };

  const comprobar = () => {
    const ok = pintadas.length === reto.numerador;
    setVerificado(ok ? 'ok' : 'error');
    sonar(ok ? 'correcto' : 'incorrecto');
    if (ok) setAciertos((a) => a + 1);
  };

  const siguiente = () => {
    if (i + 1 < retos.length) {
      setI(i + 1);
      setPintadas([]);
      setVerificado(null);
    } else onLogro({ aciertos, total: retos.length });
  };

  return (
    <div>
      <p className="mb-3 text-center text-sm font-bold text-slate-500">
        Reto {i + 1} de {retos.length}
      </p>
      <div className="mb-4 flex items-center justify-center gap-4">
        <span className="text-lg font-semibold">Pinta</span>
        <span className="flex flex-col items-center text-4xl font-extrabold leading-none text-marca-700" aria-label={`${reto.numerador} de ${reto.denominador}`}>
          <span>{reto.numerador}</span>
          <span className="my-1 h-1 w-10 rounded bg-marca-700" />
          <span>{reto.denominador}</span>
        </span>
      </div>
      <Figura forma={reto.forma} partes={reto.denominador} pintadas={pintadas} alternar={alternar} />
      <p className="mt-3 text-center text-lg" aria-live="polite">
        Pintaste <strong>{pintadas.length}</strong> de <strong>{reto.denominador}</strong> partes
      </p>
      {verificado ? (
        <Retroalimentacion
          tipo={verificado}
          titulo={verificado === 'ok' ? `¡Exacto! ${reto.numerador}/${reto.denominador}` : 'Revisa cuántas partes pintaste'}
          accion={
            verificado === 'ok' ? (
              <AvanceAuto ms={2600} onAvanzar={siguiente} />
            ) : null
          }
        >
          {verificado === 'error' && `El número de arriba (${reto.numerador}) dice cuántas partes debes pintar.`}
        </Retroalimentacion>
      ) : (
        <Boton className="mt-4 w-full" tamano="lg" onClick={comprobar} disabled={!pintadas.length}>
          Comprobar
        </Boton>
      )}
    </div>
  );
}
