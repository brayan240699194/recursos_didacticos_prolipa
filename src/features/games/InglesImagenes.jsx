import { Languages } from 'lucide-react';
import MarcoRondas, { EscenaJuego, Opciones, PistaTeclado } from './MarcoRondas.jsx';
import { INTENTOS_RONDA, MODOS, configDe, evaluarRespuesta, explicacionRonda, generarPartida, pistaRonda } from '../../dominio/juegos/inglesLogica.js';

// Inglés con imágenes: tocar el dibujo de una palabra, decir cómo se escribe en inglés y su significado.
// La palabra se lee en voz alta en inglés. El docente elige el tema o escribe sus palabras con un emoji.
// { tipo: "ingles", titulo?, instruccion?, modo?: "mixto"|"imagen"|"palabra"|"espanol", tema?: "todos"|"animales"|"frutas"|"escuela"|"casa"|"naturaleza"|"transporte", rondas?: 3..15, pares?: [["dog","🐶"]] }

function Tarjeta({ ronda, ctx }) {
  return (
    <div className="in-card">
      {ronda.tipo === 'palabra' ? <span className="in-emoji" role="img" aria-label={ronda.es}>{ronda.emoji}</span> : <span className="in-palabra">{ronda.en}</span>}
      {ctx.resuelta && ronda.tipo !== 'espanol' && ronda.es !== ronda.en && <span className="in-es">{ronda.es}</span>}
      {ctx.resuelta && ronda.tipo === 'espanol' && <span className="in-es">{ronda.emoji}</span>}
      <style>{'.in-card{display:flex;flex-direction:column;align-items:center;justify-content:center;gap:.3rem;min-height:10rem;padding:.8rem;text-align:center}.in-emoji{font-size:6.5rem;line-height:1}.in-palabra{font-size:2.6rem;font-weight:900;line-height:1.1}.in-es{font-size:1.1rem;font-weight:800;color:#10b981}.in-op{font-size:3rem;line-height:1}@media (max-height:700px){.in-card{min-height:6.5rem}.in-emoji{font-size:4.2rem}.in-palabra{font-size:1.8rem}.in-op{font-size:2.4rem}}@media ((min-width:768px) or (orientation:landscape)) and (max-height:520px){.in-card{min-height:4rem;gap:0}.in-emoji{font-size:2.6rem}.in-palabra{font-size:1.4rem}.in-es{font-size:.85rem}.in-op{font-size:1.8rem}}'}</style>
    </div>
  );
}

function Ronda({ ronda, ctx }) {
  const items = ronda.tipo === 'imagen'
    ? ronda.opciones.map(([en, es, emoji], k) => ({ contenido: <span className="in-op" role="img" aria-label={es}>{emoji}</span>, aria: `Opción ${k + 1}: ${es}` }))
    : ronda.opciones.map((o, k) => ({ contenido: o, aria: `Opción ${k + 1}: ${o}` }));
  return (
    <EscenaJuego ctx={ctx} escena={<Tarjeta ronda={ronda} ctx={ctx} />} ratio={ronda.tipo === 'imagen' ? 2 : 6} max="28rem" alto={ronda.tipo === 'imagen' ? 1 : 0}
      ayuda={ronda.tipo === 'imagen' ? 'Tap the picture.' : ronda.tipo === 'palabra' ? 'Choose the English word.' : 'Elige el significado.'}>
      <Opciones ctx={ctx} texto={ronda.tipo !== 'imagen'} items={items} />
      <PistaTeclado ctx={ctx}>Teclas 1 a 4</PistaTeclado>
    </EscenaJuego>
  );
}

export default function InglesImagenes({ actividad, onComplete }) {
  const cfg = configDe(actividad);
  const juego = {
    icono: Languages,
    color: '#2563eb',
    titulo: actividad.titulo || 'Inglés con imágenes',
    instruccion: actividad.instruccion || 'Aprende palabras en inglés con dibujos.',
    reglas: [`${cfg.rondas} rondas`, `${INTENTOS_RONDA} intentos por ronda`, MODOS[cfg.modo]],
    generar: () => generarPartida(cfg),
    Ronda,
    evaluar: evaluarRespuesta,
    pista: pistaRonda,
    explicacion: explicacionRonda,
    pregunta: (r) => r.pregunta,
    voz: (r) => (r.tipo === 'espanol' ? r.en : r.pregunta),
    lang: 'en-US',
    correcta: (r) => r.correcta,
    detalle: { modo: cfg.modo, tema: cfg.tema },
  };
  return <MarcoRondas juego={juego} onComplete={onComplete} />;
}
