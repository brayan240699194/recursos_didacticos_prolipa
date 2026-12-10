import { Baby } from 'lucide-react';
import MarcoRondas, { EscenaJuego, Opciones, PistaTeclado } from './MarcoRondas.jsx';
import { INTENTOS_RONDA, MODOS, configDe, evaluarRespuesta, explicacionRonda, generarPartida, pistaRonda } from '../../dominio/juegos/alfabetoLogica.js';

// Letra y dibujo (para los más pequeños): ¿con qué letra empieza el dibujo? y toca el dibujo de la letra.
// La pregunta se lee en voz alta. El docente elige las letras (vocales, comunes, todas, o las suyas).
// { tipo: "alfabeto", titulo?, instruccion?, modo?: "mixto"|"inicial"|"imagen", nivel?: "vocales"|"comunes"|"todas", rondas?: 3..15, letras?: ["m","p","s","l"] }

function Grande({ ronda, ctx }) {
  return (
    <div className="ld-card">
      {ronda.tipo === 'inicial' ? (
        <>
          <span className="ld-emoji" role="img" aria-label={ronda.nombre}>{ronda.emoji}</span>
          {ctx.resuelta && <span className="ld-nombre">{ronda.nombre}</span>}
        </>
      ) : (
        <span className="ld-letra" aria-label={`Letra ${ronda.letra}`}>{ronda.letra}<small>{ronda.letra.toLowerCase()}</small></span>
      )}
      <style>{'.ld-card{display:flex;flex-direction:column;align-items:center;justify-content:center;min-height:11rem;padding:.5rem}.ld-emoji{font-size:7rem;line-height:1}.ld-nombre{font-weight:900;font-size:1.6rem}.ld-letra{font-size:7.5rem;font-weight:900;line-height:1;color:var(--mj-acento)}.ld-letra small{font-size:.6em;margin-left:.1em;color:var(--mj-tinta)}.ld-opcion-emoji{font-size:3rem;line-height:1}@media (max-height:700px){.ld-emoji,.ld-letra{font-size:5rem}.ld-card{min-height:8rem}.ld-opcion-emoji{font-size:2.4rem}}@media ((min-width:768px) or (orientation:landscape)) and (max-height:520px){.ld-emoji,.ld-letra{font-size:3.5rem}.ld-card{min-height:5rem}.ld-opcion-emoji{font-size:1.8rem}}'}</style>
    </div>
  );
}

function Ronda({ ronda, ctx }) {
  const items = ronda.tipo === 'inicial'
    ? ronda.opciones.map((o, k) => ({ contenido: o, aria: `Opción ${k + 1}: letra ${o}` }))
    : ronda.opciones.map(([emoji, nombre], k) => ({ contenido: <span className="ld-opcion-emoji" role="img" aria-label={nombre}>{emoji}</span>, aria: `Opción ${k + 1}: ${nombre}` }));
  return (
    <EscenaJuego ctx={ctx} escena={<Grande ronda={ronda} ctx={ctx} />} ratio={1.4} max="26rem" alto={ronda.tipo === 'imagen' ? 1 : 0}
      ayuda={ronda.tipo === 'inicial' ? 'Di el nombre del dibujo despacio.' : 'Toca el dibujo correcto.'}>
      <Opciones ctx={ctx} items={items} />
      <PistaTeclado ctx={ctx}>Teclas 1 a 4</PistaTeclado>
    </EscenaJuego>
  );
}

export default function LetraDibujo({ actividad, onComplete }) {
  const cfg = configDe(actividad);
  const juego = {
    icono: Baby,
    color: '#f59e0b',
    titulo: actividad.titulo || 'Letra y dibujo',
    instruccion: actividad.instruccion || 'Descubre con qué letra empieza cada dibujo.',
    reglas: [`${cfg.rondas} rondas`, `${INTENTOS_RONDA} intentos por ronda`, MODOS[cfg.modo]],
    generar: () => generarPartida(cfg),
    Ronda,
    evaluar: evaluarRespuesta,
    pista: pistaRonda,
    explicacion: explicacionRonda,
    pregunta: (r) => r.pregunta,
    voz: (r) => (r.tipo === 'inicial' ? `¿Con qué letra empieza ${r.nombre}?` : `Toca el dibujo que empieza con la letra ${r.letra}`),
    correcta: (r) => r.correcta,
    detalle: { modo: cfg.modo, nivel: cfg.nivel },
  };
  return <MarcoRondas juego={juego} onComplete={onComplete} />;
}
