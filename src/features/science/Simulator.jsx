import { lazy, Suspense, useState } from 'react';
import Cargando from '../../ui/componentes/Cargando.jsx';
import Encabezado from '../lesson/activities/Encabezado.jsx';
import { Preguntas } from '../lesson/activities/MultipleChoice.jsx';

// Simuladores livianos en SVG + React (sin motores de física pesados).
// Para agregar uno: créalo con props { config, onLogro({ aciertos, total, detalle }) } y regístralo aquí.
const SIMULADORES = {
  circuito: lazy(() => import('./CircuitSim.jsx')),
  'ciclo-agua': lazy(() => import('./WaterCycleSim.jsx')),
  fracciones: lazy(() => import('./FractionsSim.jsx')),
  monedas: lazy(() => import('../finance/CoinsSim.jsx')),
};

export default function Simulator({ actividad, onComplete }) {
  const [fase, setFase] = useState('sim');
  const [resSim, setResSim] = useState(null);
  const Sim = SIMULADORES[actividad.simulador];

  const alLograr = (r) => {
    setResSim(r);
    if (actividad.preguntas?.length) setFase('preguntas');
    else onComplete(r);
  };

  // Los simuladores son juegos a pantalla completa: sin cabecera ni consigna sobre el juego.
  if (fase === 'sim' && Sim) {
    return (
      <Suspense fallback={<Cargando texto="Preparando simulador…" />}>
        <Sim config={actividad.config || {}} onLogro={alLograr} titulo={actividad.titulo} />
      </Suspense>
    );
  }

  return (
    <div className="tarjeta">
      <Encabezado
        tipo={actividad.simulador === 'monedas' ? '🪙 Educación financiera' : '🔬 Simulador'}
        titulo={actividad.titulo}
        instruccion={fase === 'sim' ? actividad.instruccion : '¡Ahora responde lo que aprendiste!'}
      />
      {fase === 'sim' ? (
        Sim ? (
          <Suspense fallback={<Cargando texto="Preparando simulador…" />}>
            <Sim config={actividad.config || {}} onLogro={alLograr} />
          </Suspense>
        ) : (
          <p>Simulador desconocido: {actividad.simulador}</p>
        )
      ) : (
        <Preguntas
          preguntas={actividad.preguntas}
          onFin={(rp) =>
            onComplete({ aciertos: resSim.aciertos + rp.aciertos, total: resSim.total + rp.total, detalle: { simulador: resSim.detalle, preguntas: rp.detalle } })
          }
        />
      )}
    </div>
  );
}
