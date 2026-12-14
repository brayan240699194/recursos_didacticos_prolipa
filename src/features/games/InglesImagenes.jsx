import { Languages } from 'lucide-react';
import MarcoRondas, { EscenaJuego, Opciones, PistaTeclado } from './MarcoRondas.jsx';
import { PALETAS, cssRondasInfantil } from './marcoInfantil.js';
import { INTENTOS_RONDA, MODOS, configDe, evaluarRespuesta, explicacionRonda, generarPartida, pistaRonda } from '../../dominio/juegos/inglesLogica.js';

const TEMA = cssRondasInfantil('mj-ingles', PALETAS.indigo, { figuraClara: false });

// Inglés con imágenes: tocar el dibujo de una palabra, decir cómo se escribe en inglés y su significado.
// La palabra se lee en voz alta en inglés. El docente elige el tema o escribe sus palabras con un emoji.
// { tipo: "ingles", titulo?, instruccion?, modo?: "mixto"|"imagen"|"palabra"|"espanol", tema?: "todos"|"animales"|"frutas"|"escuela"|"casa"|"naturaleza"|"transporte", rondas?: 3..15, pares?: [["dog","🐶"]] }

function Tarjeta({ ronda, ctx }) {
  return (
    <div className="mj-card in-card">
      {ronda.tipo === 'palabra' ? <span className="in-emoji" role="img" aria-label={ronda.es}>{ronda.emoji}</span> : <span className="in-palabra">{ronda.en}</span>}
      {ctx.resuelta && ronda.tipo !== 'espanol' && ronda.es !== ronda.en && <span className="in-es">{ronda.es}</span>}
      {ctx.resuelta && ronda.tipo === 'espanol' && <span className="in-es">{ronda.emoji}</span>}
      <style>{'.in-emoji{font-size:clamp(3.5rem,42cqmin,12rem);line-height:1}.in-palabra{font-size:clamp(1.8rem,16cqmin,5rem);font-weight:900;line-height:1.1}.in-es{padding:.2rem .9rem;border-radius:999px;font-size:clamp(1rem,6cqmin,1.8rem);font-weight:900;color:#10b981;background:color-mix(in srgb,#10b981 14%,transparent);animation:mj-entra .25s ease-out}.in-op{font-size:3rem;line-height:1}@media (max-height:700px){.in-op{font-size:2.4rem}}@media ((min-width:768px) or (orientation:landscape)) and (max-height:520px){.in-op{font-size:1.8rem}}'}</style>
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
    clase: 'mj-ingles',
    estilos: TEMA,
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
