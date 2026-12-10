import { ArrowLeftRight } from 'lucide-react';
import MarcoRondas, { EscenaJuego, Opciones, PistaTeclado } from './MarcoRondas.jsx';
import { INTENTOS_RONDA, MODOS, configDe, evaluarRespuesta, explicacionRonda, generarPartida, pistaRonda } from '../../dominio/juegos/sinonimosLogica.js';

// Sinónimos y antónimos: elegir la palabra que significa lo mismo (o lo contrario).
// Con banco propio por nivel, o con las parejas que escriba el docente (eligiendo «Solo sinónimos» o «Solo antónimos»).
// { tipo: "sinonimos", titulo?, instruccion?, modo?: "mixto"|"sinonimos"|"antonimos", nivel?: "facil"|"medio"|"dificil", rondas?: 3..15, pares?: [["frío","caliente"]] }

function Tarjeta({ ronda, ctx }) {
  const sin = ronda.tipo === 'sinonimo';
  const color = sin ? '#2563eb' : '#e11d48';
  return (
    <div className="sn-card" style={{ '--sn': color }}>
      <span className="sn-etiqueta">{sin ? '= significa lo mismo' : '↔ significa lo contrario'}</span>
      <span className="sn-palabra">{ronda.palabra}</span>
      <span className="sn-flecha" aria-hidden="true">{sin ? '＝' : '⇄'}</span>
      <span className={`sn-palabra sn-respuesta ${ctx.resuelta ? 'sn-ver' : ''}`}>{ctx.resuelta ? ronda.respuesta : '?'}</span>
      <style>{'.sn-card{display:flex;flex-direction:column;align-items:center;justify-content:center;gap:.4rem;min-height:11rem;padding:.8rem;text-align:center}.sn-etiqueta{font-size:.85rem;font-weight:800;color:var(--sn)}.sn-palabra{font-size:2.2rem;font-weight:900;line-height:1.05;word-break:break-word}.sn-flecha{font-size:1.6rem;color:var(--sn);font-weight:900}.sn-respuesta{color:var(--mj-suave)}.sn-ver{color:#10b981}@media ((min-width:768px) or (orientation:landscape)) and (max-height:520px){.sn-card{min-height:6rem;gap:.1rem}.sn-palabra{font-size:1.4rem}.sn-flecha{font-size:1rem}}@media (max-height:700px){.sn-card{min-height:8rem}.sn-palabra{font-size:1.8rem}}'}</style>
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
