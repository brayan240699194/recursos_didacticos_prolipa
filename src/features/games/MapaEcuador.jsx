import { Map as MapaIcono } from 'lucide-react';
import MarcoRondas, { EscenaJuego, Marcado, Opciones, PistaTeclado } from './MarcoRondas.jsx';
import { PALETAS, cssRondasInfantil } from './marcoInfantil.js';
import { COLOR_REGION, INTENTOS_RONDA, MODOS, PROVINCIAS, REGIONES, configDe, evaluarRespuesta, explicacionRonda, generarPartida, pistaRonda, porId } from '../../dominio/juegos/mapaLogica.js';
import { ALTO_MAPA, ANCHO_MAPA, GEOMETRIA, RECUADRO_GALAPAGOS } from '../../dominio/juegos/mapaGeometria.js';

const TEMA = cssRondasInfantil('mj-mapa', PALETAS.verde, { figuraClara: false });

// Mapa del Ecuador: las 24 provincias con su forma real (siluetas simplificadas en dominio/juegos/mapaGeometria.js; Galápagos en un recuadro).
// Ubicar provincias, reconocer su región y conocer su capital. El docente elige el modo, el nivel y las rondas.
// { tipo: "mapa", titulo?, instruccion?, modo?: "mixto"|"ubicar"|"region"|"capital", nivel?: "facil"|"medio"|"dificil", rondas?: 3..15 }

const LEYENDA_Y = ALTO_MAPA + 14;
const ALTO_TOTAL = ALTO_MAPA + 40;

function Mapa({ ronda, ctx }) {
  const ubicar = ronda.tipo === 'ubicar';
  const jugando = ubicar && !ctx.resuelta;
  const rg = RECUADRO_GALAPAGOS;
  return (
    <svg viewBox={`0 0 ${ANCHO_MAPA} ${ALTO_TOTAL}`} className="mj-svg" role={jugando ? 'group' : 'img'} aria-label="Mapa de las provincias del Ecuador">
      <rect x={rg.x} y={rg.y} width={rg.ancho} height={rg.alto} rx="8" fill="none" stroke="var(--mj-tinta)" strokeWidth="1" strokeDasharray="5 4" opacity="0.4" />
      {PROVINCIAS.map((p) => {
        const g = GEOMETRIA[p.id];
        const objetivo = p.id === ronda.prov;
        const mala = ubicar && ctx.probadas.includes(p.id);
        const stroke = ctx.resuelta && objetivo ? '#10b981' : mala ? '#ef4444' : !ubicar && objetivo ? '#facc15' : 'var(--mj-tinta)';
        const grosor = (ctx.resuelta && objetivo) || mala || (!ubicar && objetivo) ? 4 : 1;
        const mostrarNombre = ctx.resuelta && objetivo;
        return (
          <g key={p.id}>
            <path d={g.d} fill={COLOR_REGION[p.region]} stroke={stroke} strokeWidth={grosor} strokeLinejoin="round"
              {...(jugando ? {
                role: 'button', tabIndex: 0, 'aria-label': p.nombre, style: { cursor: 'pointer' },
                onClick: () => !mala && ctx.responder(p.id),
                onKeyDown: (e) => { if (e.key === ' ' || e.key === 'Enter') { e.preventDefault(); e.stopPropagation(); if (!mala) ctx.responder(p.id); } },
              } : {})} />
            {mala && <text x={g.cx} y={g.cy} textAnchor="middle" dominantBaseline="central" fontSize="26" fontWeight="900" fill="#7f1d1d" pointerEvents="none">✗</text>}
            {mostrarNombre && (
              <text x={g.cx} y={g.cy} textAnchor="middle" dominantBaseline="central" fontSize="17" fontWeight="900" fill="#0f172a" stroke="#fff" strokeWidth="3" paintOrder="stroke" pointerEvents="none">{p.nombre}</text>
            )}
          </g>
        );
      })}
      {Object.entries(REGIONES).map(([k, nombre], i) => (
        <g key={k}>
          <rect x={i * 130 + 10} y={LEYENDA_Y} width="18" height="18" rx="4" fill={COLOR_REGION[k]} />
          <text x={i * 130 + 36} y={LEYENDA_Y + 10} dominantBaseline="central" fontSize="16" className="mj-txt">{nombre}</text>
        </g>
      ))}
    </svg>
  );
}

function Ronda({ ronda, ctx }) {
  const p = porId(ronda.prov);
  const items = ronda.tipo === 'region' ? ronda.opciones.map((k, i) => ({ contenido: REGIONES[k], aria: `Opción ${i + 1}: ${REGIONES[k]}` })) : ronda.tipo === 'capital' ? ronda.opciones.map((o, i) => ({ contenido: o, aria: `Opción ${i + 1}: ${o}` })) : [];
  return (
    <EscenaJuego ctx={ctx} escena={<Mapa ronda={ronda} ctx={ctx} />} ratio={ANCHO_MAPA / ALTO_TOTAL} max="30rem"
      ayuda={ronda.tipo === 'ubicar' ? 'Toca la provincia en el mapa.' : 'La provincia con borde amarillo.'}>
      {ronda.tipo === 'ubicar' ? (
        <Marcado nota="Toca su provincia en el mapa"><span style={{ fontSize: '1.5rem' }}>{p.nombre}</span></Marcado>
      ) : (
        <>
          <Opciones ctx={ctx} texto items={items} columnas={ronda.tipo === 'region' ? 2 : 1} />
          <PistaTeclado ctx={ctx}>Teclas 1 a {items.length}</PistaTeclado>
        </>
      )}
    </EscenaJuego>
  );
}

export default function MapaEcuador({ actividad, onComplete }) {
  const cfg = configDe(actividad);
  const juego = {
    icono: MapaIcono,
    color: '#15803d',
    clase: 'mj-mapa',
    estilos: TEMA,
    titulo: actividad.titulo || 'Mapa del Ecuador',
    instruccion: actividad.instruccion || 'Ubica las provincias, descubre su región y aprende sus capitales.',
    reglas: [`${cfg.rondas} rondas`, `${INTENTOS_RONDA} intentos por ronda`, MODOS[cfg.modo]],
    generar: () => generarPartida(cfg),
    Ronda,
    evaluar: evaluarRespuesta,
    pista: pistaRonda,
    explicacion: explicacionRonda,
    pregunta: (r) => r.pregunta,
    correcta: (r) => (r.tipo === 'ubicar' ? r.prov : r.correcta),
    detalle: { modo: cfg.modo, nivel: cfg.nivel },
  };
  return <MarcoRondas juego={juego} onComplete={onComplete} />;
}
