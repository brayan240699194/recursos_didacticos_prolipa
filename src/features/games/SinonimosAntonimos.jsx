import { ArrowLeftRight } from 'lucide-react';
import MarcoRondas, { EscenaJuego, Opciones, PistaTeclado } from './MarcoRondas.jsx';
import { INTENTOS_RONDA, MODOS, configDe, evaluarRespuesta, explicacionRonda, generarPartida, pistaRonda } from '../../dominio/juegos/sinonimosLogica.js';

// Sinónimos y antónimos: elegir la palabra que significa lo mismo (o lo contrario).
// Con banco propio por nivel, o con las parejas que escriba el docente (eligiendo «Solo sinónimos» o «Solo antónimos»).
// { tipo: "sinonimos", titulo?, instruccion?, modo?: "mixto"|"sinonimos"|"antonimos", nivel?: "facil"|"medio"|"dificil", rondas?: 3..15, pares?: [["frío","caliente"]] }

const ESTILOS = `
.sn-card{--sn-fondo:color-mix(in srgb,var(--sn) 9%,transparent);display:flex;flex-direction:column;align-items:center;justify-content:center;gap:.7rem;min-height:11rem;height:100%;padding:1rem;text-align:center;border-radius:inherit;background:radial-gradient(circle at 50% 0%,var(--sn-fondo),transparent 70%)}
.sn-etiqueta{display:inline-flex;align-items:center;gap:.4rem;padding:.3rem .9rem;border-radius:999px;font-size:.85rem;font-weight:900;letter-spacing:.02em;color:var(--sn);background:color-mix(in srgb,var(--sn) 14%,transparent);border:1.5px solid color-mix(in srgb,var(--sn) 35%,transparent)}
.sn-palabra{display:flex;align-items:center;justify-content:center;max-width:100%;min-width:55%;padding:.45rem 1.4rem;border-radius:1.1rem;font-size:clamp(2rem,11cqmin,4.5rem);font-weight:900;line-height:1.1;word-break:break-word;border:2px solid var(--mj-borde);background:var(--mj-tarjeta)}
.sn-flecha{display:grid;place-items:center;width:2.6rem;height:2.6rem;border-radius:50%;font-size:1.5rem;font-weight:900;color:#fff;background:var(--sn);box-shadow:0 4px 14px color-mix(in srgb,var(--sn) 45%,transparent)}
.sn-respuesta{color:var(--mj-suave);border:2px dashed color-mix(in srgb,var(--sn) 55%,transparent);background:transparent}
.sn-ver{color:#10b981;border:2px solid #10b981;background:color-mix(in srgb,#10b981 12%,transparent);animation:sn-sube .35s ease-out}
@keyframes sn-sube{from{opacity:0;transform:translateY(.6rem) scale(.95)}to{opacity:1;transform:none}}
@media ((min-width:768px) or (orientation:landscape)) and (max-height:520px){.sn-card{min-height:6rem;gap:.3rem;padding:.4rem}.sn-palabra{font-size:1.5rem;padding:.2rem 1rem}.sn-flecha{width:1.7rem;height:1.7rem;font-size:1rem}.sn-etiqueta{font-size:.7rem;padding:.15rem .6rem}}
@media (max-height:700px){.sn-card{min-height:8rem;gap:.45rem}}
@media (prefers-reduced-motion:reduce){.sn-ver{animation:none}}
`;

function Tarjeta({ ronda, ctx }) {
  const sin = ronda.tipo === 'sinonimo';
  const color = sin ? '#2563eb' : '#e11d48';
  return (
    <div className="sn-card" style={{ '--sn': color }}>
      <span className="sn-etiqueta">{sin ? '＝ significa lo mismo' : '⇄ significa lo contrario'}</span>
      <span className="sn-palabra">{ronda.palabra}</span>
      <span className="sn-flecha" aria-hidden="true">{sin ? '＝' : '⇄'}</span>
      <span className={`sn-palabra sn-respuesta ${ctx.resuelta ? 'sn-ver' : ''}`}>{ctx.resuelta ? ronda.respuesta : '?'}</span>
      <style>{ESTILOS}</style>
    </div>
  );
}

function Ronda({ ronda, ctx }) {
  return (
    <EscenaJuego ctx={ctx} escena={<Tarjeta ronda={ronda} ctx={ctx} />} ratio={1.8} max="30rem" ayuda={ronda.tipo === 'sinonimo' ? 'Elige la que significa lo mismo.' : 'Elige la que significa lo contrario.'}>
      <Opciones ctx={ctx} texto items={ronda.opciones.map((o, k) => ({ contenido: o, aria: `Opción ${k + 1}: ${o}` }))} />
      <PistaTeclado ctx={ctx}>Teclas 1 a {ronda.opciones.length}</PistaTeclado>
    </EscenaJuego>
  );
}

export default function SinonimosAntonimos({ actividad, onComplete }) {
  const cfg = configDe(actividad);
  const modo = cfg.propias.length && cfg.modo === 'mixto' ? 'sinonimos' : cfg.modo;
  const juego = {
    icono: ArrowLeftRight,
    color: '#2563eb',
    titulo: actividad.titulo || 'Sinónimos y antónimos',
    instruccion: actividad.instruccion || 'Elige la palabra que significa lo mismo o lo contrario.',
    reglas: [`${cfg.rondas} rondas`, `${INTENTOS_RONDA} intentos por ronda`, MODOS[modo]],
    generar: () => generarPartida(cfg),
    Ronda,
    evaluar: evaluarRespuesta,
    pista: pistaRonda,
    explicacion: explicacionRonda,
    pregunta: (r) => r.pregunta,
    correcta: (r) => r.correcta,
    detalle: { modo, nivel: cfg.nivel },
  };
  return <MarcoRondas juego={juego} onComplete={onComplete} />;
}
