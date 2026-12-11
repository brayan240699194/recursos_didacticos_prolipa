import { useState } from 'react';
import Boton from '../../ui/componentes/Boton.jsx';
import { AvanceAuto } from '../games/comun.jsx';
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
  const lado = e.r * 2 + 6;
  return (
    <button type="button" onClick={onClick} aria-label={ariaLabel} className="transition active:scale-90">
      {/* El tamaño sigue al del recuadro (--tam = la moneda más grande) para que se vea bien en cualquier pantalla. */}
      <svg style={{ width: `calc(var(--tam) * ${(lado / 68).toFixed(3)})`, height: 'auto' }} viewBox={`0 0 ${lado} ${lado}`} aria-hidden="true">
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

const ESTILOS = `
.mn { container-type: size; height: calc(100dvh - 7.5rem); min-height: 0; display: flex; flex-direction: column; gap: clamp(.4rem, 2cqmin, 1rem); overflow: hidden; padding: clamp(.6rem, 2.5cqmin, 1.5rem); }
.ajuste-caja > .modo-juego > .mn { height: 100%; }
.mn { --tam: clamp(3.2rem, 15cqmin, 7rem); }
.mn-reto { display: flex; align-items: center; justify-content: center; gap: clamp(.6rem, 3cqmin, 1.5rem); border-radius: 1.5rem; background: #fefce8; padding: clamp(.4rem, 2cqmin, 1rem); flex-shrink: 0; }
:root.oscuro .mn-reto { background: #3a2f12; }
.mn-reto-icono { font-size: clamp(2.5rem, 12cqmin, 5rem); line-height: 1; }
.mn-reto-nombre { font-weight: 700; font-size: clamp(1rem, 3.6cqmin, 1.6rem); line-height: 1.1; }
.mn-reto-precio { font-weight: 800; font-size: clamp(1.9rem, 8cqmin, 3.6rem); line-height: 1.05; color: #047857; }
:root.oscuro .mn-reto-precio { color: #6ee7b7; }
.mn-cuerpo { flex: 1; min-height: 0; display: flex; flex-direction: column; gap: clamp(.4rem, 2cqmin, 1rem); }
.mn-monedas { display: flex; flex-wrap: wrap; align-items: flex-end; justify-content: center; align-content: center; gap: clamp(.25rem, 1.5cqmin, .75rem); flex-shrink: 0; }
.mn-bandeja { flex: 1; min-height: 5rem; display: flex; flex-wrap: wrap; align-content: flex-start; gap: .15rem; overflow: hidden; border: 4px dashed #fde047; border-radius: 1.5rem; padding: .5rem; background: var(--color-superficie); }
.mn-vacio { margin: auto; text-align: center; color: var(--color-suave); font-weight: 700; font-size: clamp(.85rem, 3cqmin, 1.25rem); }
.mn-pie { flex-shrink: 0; display: flex; flex-direction: column; gap: .4rem; }
.mn-total { text-align: center; font-weight: 800; font-size: clamp(1.25rem, 5cqmin, 2.25rem); line-height: 1.1; }
.mn-aviso { text-align: center; font-weight: 800; font-size: clamp(.9rem, 3cqmin, 1.25rem); line-height: 1.15; }
.mn-pie > button { min-height: 3rem; }
@container (min-width: 40rem) and (min-aspect-ratio: 13/10) {
  .mn-cuerpo { flex-direction: row; align-items: stretch; }
  .mn-monedas { flex: 0 0 42%; flex-direction: row; align-content: center; }
  .mn-bandeja { min-height: 0; }
}
`;

export default function CoinsSim({ config, onLogro, titulo }) {
  const retos = config.retos || [];
  const monedas = config.monedas || [1, 5, 10, 25, 50, 100];
  const [i, setI] = useState(0);
  const [bandeja, setBandeja] = useState([]);
  const [verificado, setVerificado] = useState(null);
  const [aciertos, setAciertos] = useState(0);
  const reto = retos[i];
  const total = bandeja.reduce((s, m) => s + m, 0);
  if (!reto) return <p className="tarjeta text-center font-bold text-suave">Esta actividad no tiene retos para jugar.</p>;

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

  const aviso =
    verificado === 'ok'
      ? bandeja.length > 3 ? '¡Pago exacto! ¿Podrías pagar lo mismo con menos monedas?' : '¡Pago exacto!'
      : verificado === 'error'
        ? total > reto.precio ? 'Te pasaste: quita alguna moneda' : 'Te falta dinero'
        : '';

  return (
    <div className="tarjeta mn">
      <style>{ESTILOS}</style>
      {titulo && <h2 className="sr-only">{titulo}</h2>}
      <div className="mn-reto">
        <span className="mn-reto-icono" aria-hidden="true">{reto.icono}</span>
        <div>
          <p className="mn-reto-nombre">{reto.producto}</p>
          <p className="mn-reto-precio">{formatear(reto.precio)}</p>
        </div>
      </div>

      <div className="mn-cuerpo">
        <div className="mn-monedas" role="group" aria-label="Monedas disponibles">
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
        <div className="mn-bandeja" aria-label="Monedas para pagar">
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
          {!bandeja.length && <p className="mn-vacio">Toca las monedas de arriba para pagar el precio exacto</p>}
        </div>
      </div>

      <div className="mn-pie">
        <p className={`mn-total ${total > reto.precio ? 'text-rose-600' : ''}`} aria-live="polite">
          Llevas: {formatear(total)}
        </p>
        {aviso && (
          <p role="status" className={`mn-aviso ${verificado === 'ok' ? 'text-emerald-700' : 'text-rose-600'}`}>
            {aviso}
          </p>
        )}
        {verificado === 'ok' ? (
          <AvanceAuto ms={bandeja.length > 3 ? 3200 : 2200} onAvanzar={siguiente} ultima={i + 1 >= retos.length} />
        ) : (
          <Boton className="w-full" tamano="lg" onClick={comprobar} disabled={!bandeja.length}>
            Pagar
          </Boton>
        )}
      </div>
    </div>
  );
}
