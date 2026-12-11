import { useState } from 'react';
import Boton from '../../ui/componentes/Boton.jsx';
import { sonar } from '../../ui/sonido.js';
import MarcoSim from './MarcoSim.jsx';

// Circuito simple: pila + interruptor + foco + un HUECO donde el niño coloca un material.
// La corriente fluye solo si el interruptor está cerrado Y el material es conductor.
export default function CircuitSim({ config, onLogro, titulo }) {
  const materiales = config.materiales || [];
  const [material, setMaterial] = useState(null);
  const [cerrado, setCerrado] = useState(false);
  const [probados, setProbados] = useState({}); // id -> conduce
  const encendido = cerrado && material?.conduce;
  const objetivoCompleto = config.probarTodos ? Object.keys(probados).length === materiales.length : Object.values(probados).some(Boolean);

  const colocar = (m) => {
    setMaterial(m);
    sonar('click');
    if (cerrado) registrar(m);
  };
  const alternar = () => {
    const nuevo = !cerrado;
    setCerrado(nuevo);
    if (nuevo && material) registrar(material);
  };
  const registrar = (m) => {
    setProbados((p) => ({ ...p, [m.id]: m.conduce }));
    sonar(m.conduce ? 'luz' : 'paso');
  };

  const cable = encendido ? '#f59e0b' : '#475569';

  return (
    <MarcoSim titulo={titulo}>
      <div className="sim-escena">
      <svg viewBox="0 0 400 260" role="img" aria-label={`Circuito. Interruptor ${cerrado ? 'cerrado' : 'abierto'}. ${material ? `En el hueco: ${material.nombre}.` : 'Hueco vacío.'} Foco ${encendido ? 'encendido' : 'apagado'}.`}>
        {/* cables */}
        <path d="M 60 200 L 60 60 L 150 60" stroke={cable} strokeWidth="6" fill="none" strokeLinecap="round" />
        <path d="M 250 60 L 340 60 L 340 200 L 260 200" stroke={cable} strokeWidth="6" fill="none" strokeLinecap="round" />
        <path d="M 190 200 L 160 200" stroke={cable} strokeWidth="6" fill="none" strokeLinecap="round" />
        <path d="M 100 200 L 60 200" stroke={cable} strokeWidth="6" fill="none" strokeLinecap="round" />
        {/* electrones animados */}
        {encendido && (
          <path d="M 60 200 L 60 60 L 340 60 L 340 200 L 60 200" stroke="#fde047" strokeWidth="3" fill="none" strokeDasharray="4 18">
            <animate attributeName="stroke-dashoffset" from="0" to="-44" dur="0.6s" repeatCount="indefinite" />
          </path>
        )}
        {/* pila */}
        <g>
          <rect x="50" y="92" width="20" height="10" rx="2" fill="#065f46" />
          <rect x="38" y="100" width="44" height="74" rx="8" fill="#10b981" stroke="#065f46" strokeWidth="3" />
          <text x="60" y="124" textAnchor="middle" fontSize="18" fontWeight="bold" fill="#fff">+</text>
          <text x="60" y="164" textAnchor="middle" fontSize="18" fontWeight="bold" fill="#fff">−</text>
        </g>
        {/* foco */}
        <g transform="translate(200 60)">
          {encendido && <circle r="48" fill="#fde047" opacity="0.45" />}
          <circle r="28" fill={encendido ? '#fde047' : '#e2e8f0'} stroke="#64748b" strokeWidth="3" />
          <path d="M -8 6 L -4 -6 L 0 6 L 4 -6 L 8 6" stroke={encendido ? '#b45309' : '#94a3b8'} strokeWidth="2.5" fill="none" />
          <rect x="-14" y="26" width="28" height="14" rx="3" fill="#94a3b8" />
          <line x1="-50" y1="0" x2="-28" y2="0" stroke={cable} strokeWidth="6" />
          <line x1="28" y1="0" x2="50" y2="0" stroke={cable} strokeWidth="6" />
        </g>
        {/* interruptor */}
        <g transform="translate(100 200)">
          <circle r="7" fill="#334155" />
          <circle cx="60" r="7" fill="#334155" />
          <line x1="0" y1="0" x2={cerrado ? 60 : 50} y2={cerrado ? 0 : -32} stroke="#334155" strokeWidth="7" strokeLinecap="round" style={{ transition: 'all .25s' }} />
        </g>
        {/* hueco */}
        <g transform="translate(225 200)">
          <rect x="-36" y="-26" width="72" height="52" rx="12" fill={material ? '#fff' : '#f1f5f9'} stroke="#94a3b8" strokeWidth="2.5" strokeDasharray={material ? undefined : '6 4'} />
          <text y="12" textAnchor="middle" fontSize="32">{material ? material.icono : '?'}</text>
        </g>
      </svg>
      </div>

      <div className="sim-panel">
      <div className="flex justify-center">
        <Boton variante={cerrado ? 'peligro' : 'exito'} onClick={alternar} className="w-full">
          {cerrado ? '🔓 Abrir interruptor' : '🔒 Cerrar interruptor'}
        </Boton>
      </div>

      <p className="text-xs font-bold text-suave">Elige qué poner en el hueco:</p>
      <div className="grid grid-cols-2 gap-1.5">
        {materiales.map((m) => (
          <button
            key={m.id}
            type="button"
            onClick={() => colocar(m)}
            aria-pressed={material?.id === m.id}
            className={`flex items-center gap-2 rounded-xl border-2 border-b-4 bg-white p-1.5 text-left text-xs font-semibold ${material?.id === m.id ? 'border-marca-500 ring-2 ring-marca-300' : 'border-slate-200'}`}
          >
            <span className="text-xl" aria-hidden="true">{m.icono}</span>
            <span className="flex-1">{m.nombre}</span>
            {m.id in probados && <span title={probados[m.id] ? 'Conduce' : 'No conduce'}>{probados[m.id] ? '⚡' : '🚫'}</span>}
          </button>
        ))}
      </div>

      <div className="rounded-xl bg-slate-50 p-2 text-xs" aria-live="polite">
        <p className="font-bold">Mi tabla de descubrimientos</p>
        <p>⚡ Conductores: {materiales.filter((m) => probados[m.id] === true).map((m) => m.nombre).join(', ') || '—'}</p>
        <p>🚫 Aislantes: {materiales.filter((m) => probados[m.id] === false).map((m) => m.nombre).join(', ') || '—'}</p>
      </div>

      <Boton
        className="w-full"
        variante="exito"
        tamano="lg"
        disabled={!objetivoCompleto}
        onClick={() => onLogro({ aciertos: 1, total: 1, detalle: probados })}
      >
        {objetivoCompleto ? '¡Descubrimiento listo! Continuar' : config.probarTodos ? `Prueba todos los objetos (${Object.keys(probados).length}/${materiales.length})` : 'Enciende el foco para continuar'}
      </Boton>
      </div>
    </MarcoSim>
  );
}
