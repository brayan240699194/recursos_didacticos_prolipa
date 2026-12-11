import { useState } from 'react';
import Boton from '../../ui/componentes/Boton.jsx';
import { AvanceAuto } from '../games/comun.jsx';
import { Retroalimentacion } from '../../ui/componentes/Comunes.jsx';
import { sonar } from '../../ui/sonido.js';

// Educación financiera: pagar el precio EXACTO con monedas de dólar (moneda oficial del Ecuador).
// config: { retos: [{ producto, icono, precio (en centavos) }], monedas?: [1,5,10,25,50,100] }
const ESTILO = {
  1: { fill: '#c2410c', r: 20 },
  5: { fill: '#94a3b8', r: 24 },
  10: { fill: '#cbd5e1', r: 21 },
  25: { fill: '#e2e8f0', r: 27 },
  50: { fill: '#d1d5db', r: 30 },
  100: { fill: '#fbbf24', r: 31 },
};
const etiqueta = (c) => (c >= 100 ? `$${c / 100}` : `${c}¢`);
export const formatear = (c) => `$${(c / 100).toFixed(2)}`;

function Moneda({ valor, onClick, ariaLabel }) {
  const e = ESTILO[valor] || ESTILO[25];
  return (
    <button type="button" onClick={onClick} aria-label={ariaLabel} className="transition active:scale-90">
      <svg width={e.r * 2 + 6} height={e.r * 2 + 6} viewBox={`0 0 ${e.r * 2 + 6} ${e.r * 2 + 6}`} aria-hidden="true">
        <circle cx={e.r + 3} cy={e.r + 5} r={e.r} fill="rgb(0 0 0 / 0.15)" />
        <circle cx={e.r + 3} cy={e.r + 3} r={e.r} fill={e.fill} stroke="rgb(0 0 0 / 0.25)" strokeWidth="2" />
        <circle cx={e.r + 3} cy={e.r + 3} r={e.r - 5} fill="none" stroke="rgb(255 255 255 / 0.5)" strokeWidth="1.5" />
        <text x={e.r + 3} y={e.r + 8} textAnchor="middle" fontSize={e.r > 24 ? 14 : 12} fontWeight="800" fill="#1f2937">
          {etiqueta(valor)}
        </text>
      </svg>
    </button>
  );
}

export default function CoinsSim({ config, onLogro }) {
  const retos = config.retos || [];
  const monedas = config.monedas || [1, 5, 10, 25, 50, 100];
  const [i, setI] = useState(0);
  const [bandeja, setBandeja] = useState([]);
  const [verificado, setVerificado] = useState(null);
  const [aciertos, setAciertos] = useState(0);
  const reto = retos[i];
  const total = bandeja.reduce((s, m) => s + m, 0);

  const comprobar = () => {
    const ok = total === reto.precio;
    setVerificado(ok ? 'ok' : 'error');
    sonar(ok ? 'moneda' : 'incorrecto');
    if (ok) setAciertos((a) => a + 1);
  };

  const siguiente = () => {
    if (i + 1 < retos.length) {
      setI(i + 1);
      setBandeja([]);
      setVerificado(null);
    } else onLogro({ aciertos, total: retos.length });
  };

  return (
    <div>
      <div className="flex items-center justify-center gap-4 rounded-3xl bg-yellow-50 p-4">
        <span className="text-6xl" aria-hidden="true">{reto.icono}</span>
        <div>
          <p className="text-lg font-semibold">{reto.producto}</p>
          <p className="text-4xl font-extrabold text-emerald-700">{formatear(reto.precio)}</p>
        </div>
      </div>

      <p className="mt-4 text-sm font-bold text-slate-500">Toca las monedas para pagar:</p>
      <div className="mt-2 flex flex-wrap items-end justify-center gap-2">
        {monedas.map((m) => (
          <Moneda
            key={m}
            valor={m}
            ariaLabel={`Agregar ${etiqueta(m)}`}
            onClick={() => {
              if (verificado === 'ok') return;
              sonar('click');
              setVerificado(null);
              setBandeja((b) => [...b, m]);
            }}
          />
        ))}
      </div>

      <div className="mt-4 min-h-24 rounded-3xl border-4 border-dashed border-yellow-300 bg-white p-3" aria-label="Monedas para pagar">
        <div className="flex flex-wrap gap-1">
          {bandeja.map((m, k) => (
            <Moneda
              key={k}
              valor={m}
              ariaLabel={`Quitar ${etiqueta(m)}`}
              onClick={() => {
                if (verificado === 'ok') return;
                setVerificado(null);
                setBandeja((b) => b.filter((_, x) => x !== k));
              }}
            />
          ))}
          {!bandeja.length && <p className="m-auto text-slate-400">Aquí van tus monedas (toca una para quitarla)</p>}
        </div>
      </div>
      <p className={`mt-2 text-center text-2xl font-extrabold ${total > reto.precio ? 'text-rose-600' : 'text-slate-700'}`} aria-live="polite">
        Llevas: {formatear(total)}
      </p>

      {verificado ? (
        <Retroalimentacion
          tipo={verificado}
          titulo={verificado === 'ok' ? '¡Pago exacto!' : total > reto.precio ? 'Te pasaste: quita alguna moneda' : 'Te falta dinero'}
          accion={
            verificado === 'ok' && (
              <AvanceAuto ms={2600} onAvanzar={siguiente} />
            )
          }
        >
          {verificado === 'ok' && bandeja.length > 3 && '¿Podrías pagar lo mismo con menos monedas?'}
        </Retroalimentacion>
      ) : (
        <Boton className="mt-4 w-full" tamano="lg" onClick={comprobar} disabled={!bandeja.length}>
          Pagar
        </Boton>
      )}
    </div>
  );
}
