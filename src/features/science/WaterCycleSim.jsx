import { useState } from 'react';
import Boton from '../../ui/componentes/Boton.jsx';
import { BotonEscuchar } from '../../ui/componentes/Comunes.jsx';
import { sonar } from '../../ui/sonido.js';
import MarcoSim from './MarcoSim.jsx';

// Ciclo del agua interactivo: el niño provoca cada etapa EN ORDEN tocando el elemento correcto.
const ETAPAS = [
  { id: 'evaporacion', objetivo: 'sol', nombre: 'Evaporación', texto: 'El sol calienta el agua del mar y se convierte en vapor que sube.' },
  { id: 'condensacion', objetivo: 'cielo', nombre: 'Condensación', texto: 'En el cielo el vapor se enfría y forma nubes de gotitas.' },
  { id: 'precipitacion', objetivo: 'nube', nombre: 'Precipitación', texto: 'Las gotas se juntan, pesan y caen como lluvia o granizo.' },
  { id: 'escorrentia', objetivo: 'montana', nombre: 'Escorrentía', texto: 'El agua baja por ríos y montañas y regresa al mar. ¡El ciclo vuelve a empezar!' },
];
const PISTAS = { sol: '☀️ el sol', cielo: '🌫️ el cielo', nube: '☁️ la nube', montana: '⛰️ la montaña' };

export default function WaterCycleSim({ onLogro, titulo }) {
  const [etapa, setEtapa] = useState(0); // etapas completadas
  const [errores, setErrores] = useState(0);
  const [aviso, setAviso] = useState(null);
  const hecho = etapa >= ETAPAS.length;
  const llego = (id) => etapa > ETAPAS.findIndex((e) => e.id === id);

  const tocar = (objetivo) => {
    if (hecho) return;
    if (ETAPAS[etapa].objetivo === objetivo) {
      sonar('correcto');
      setEtapa(etapa + 1);
      setAviso(null);
    } else {
      sonar('incorrecto');
      setErrores((e) => e + 1);
      setAviso(`Mmm… piensa: ¿qué pasa primero? Prueba tocando ${PISTAS[ETAPAS[etapa].objetivo]}.`);
    }
  };

  const zona = (objetivo, children, props) => (
    <g role="button" tabIndex={0} aria-label={`Tocar ${PISTAS[objetivo]}`} onClick={() => tocar(objetivo)} onKeyDown={(e) => e.key === 'Enter' && tocar(objetivo)} style={{ cursor: 'pointer' }} {...props}>
      {children}
    </g>
  );

  return (
    <MarcoSim titulo={titulo}>
      <div className="sim-escena">
      <svg viewBox="0 0 400 260" className="rounded-3xl" role="img" aria-label="Paisaje con sol, mar, montaña y cielo">
        <rect width="400" height="260" fill="#e0f2fe" />
        {zona('cielo', <rect x="120" y="0" width="280" height="90" fill="transparent" />)}
        {/* sol */}
        {zona(
          'sol',
          <g transform="translate(55 50)">
            <circle r="30" fill="#fbbf24">
              <animate attributeName="r" values="28;32;28" dur="3s" repeatCount="indefinite" />
            </circle>
            <text y="8" textAnchor="middle" fontSize="22">😊</text>
          </g>,
        )}
        {/* montaña */}
        {zona(
          'montana',
          <g>
            <path d="M 230 200 L 310 90 L 400 200 Z" fill="#78716c" />
            <path d="M 290 118 L 310 90 L 330 118 Z" fill="#fff" />
          </g>,
        )}
        {/* mar */}
        <rect x="0" y="200" width="400" height="60" fill="#38bdf8" />
        <path d="M 0 205 Q 20 198 40 205 T 80 205 T 120 205 T 160 205 T 200 205 T 240 205" stroke="#0284c7" strokeWidth="3" fill="none" />
        {/* río */}
        {llego('escorrentia') && <path d="M 320 130 Q 300 170 270 200" stroke="#0ea5e9" strokeWidth="8" fill="none" strokeLinecap="round" />}
        {/* vapor */}
        {llego('evaporacion') &&
          [80, 120, 160].map((x, i) => (
            <path key={x} d={`M ${x} 195 q 8 -15 0 -30 q -8 -15 0 -30`} stroke="#94a3b8" strokeWidth="4" fill="none" opacity="0.7">
              <animateTransform attributeName="transform" type="translate" values="0 0; 0 -20; 0 0" dur={`${2 + i * 0.4}s`} repeatCount="indefinite" />
            </path>
          ))}
        {/* nube */}
        {llego('condensacion') &&
          zona(
            'nube',
            <g transform="translate(200 55)">
              <ellipse cx="0" cy="0" rx="55" ry="25" fill={llego('precipitacion') ? '#64748b' : '#f8fafc'} />
              <ellipse cx="-30" cy="-12" rx="28" ry="20" fill={llego('precipitacion') ? '#64748b' : '#f8fafc'} />
              <ellipse cx="25" cy="-15" rx="30" ry="22" fill={llego('precipitacion') ? '#64748b' : '#f8fafc'} />
            </g>,
          )}
        {/* lluvia */}
        {llego('precipitacion') &&
          [170, 190, 210, 230, 250, 270].map((x, i) => (
            <line key={x} x1={x} y1="85" x2={x - 4} y2="100" stroke="#0284c7" strokeWidth="3" strokeLinecap="round">
              <animateTransform attributeName="transform" type="translate" values="0 0; -10 60" dur={`${0.7 + (i % 3) * 0.15}s`} repeatCount="indefinite" />
            </line>
          ))}
      </svg>
      </div>

      <div className="sim-panel">
        <ol className="flex justify-center gap-1.5" aria-label="Etapas del ciclo">
          {ETAPAS.map((e, i) => (
            <li key={e.id} className={`rounded-full px-2.5 py-1 text-xs font-bold ${i < etapa ? 'bg-sky-100 text-sky-900' : i === etapa ? 'bg-white text-suave ring-2 ring-sky-300' : 'bg-slate-100 text-slate-400'}`}>
              {i + 1}. {i < etapa ? e.nombre : '¿…?'}
            </li>
          ))}
        </ol>
        {etapa > 0 && (
          <div className="flex items-start gap-1 rounded-xl bg-sky-50 p-2 text-sm text-sky-900">
            <p className="flex-1">
              <strong>{ETAPAS[etapa - 1].nombre}.</strong> {ETAPAS[etapa - 1].texto}
            </p>
            <BotonEscuchar texto={`${ETAPAS[etapa - 1].nombre}. ${ETAPAS[etapa - 1].texto}`} className="size-8 text-base" />
          </div>
        )}
        <p className="sim-aviso min-h-5 text-amber-700" aria-live="polite">
          {aviso || (!hecho && etapa === 0 ? 'Pista: ¿quién calienta el agua del mar?' : '')}
        </p>
        {hecho && (
          <Boton className="w-full" variante="exito" tamano="lg" onClick={() => onLogro({ aciertos: errores <= 1 ? 1 : 0.5, total: 1, detalle: { errores } })}>
            ¡Completé el ciclo! Continuar
          </Boton>
        )}
      </div>
    </MarcoSim>
  );
}
