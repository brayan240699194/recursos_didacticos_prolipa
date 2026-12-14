import { Globe2 } from 'lucide-react';
import MarcoRondas, { EscenaJuego, Marcado, Opciones, PistaTeclado } from './MarcoRondas.jsx';
import { PALETAS, cssRondasInfantil } from './marcoInfantil.js';
import { COLOR_SUBREGION, INTENTOS_RONDA, MODOS, PAISES, SUBREGIONES, configDe, evaluarRespuesta, explicacionRonda, generarPartida, pistaRonda, porId } from '../../dominio/juegos/mapaAmericaLogica.js';
import { ALTO_AMERICA, ANCHO_AMERICA, GEOMETRIA_AMERICA } from '../../dominio/juegos/mapaAmericaGeometria.js';

const TEMA = cssRondasInfantil('mj-america', PALETAS.celeste, { figuraClara: false });

// Mapa de América: los 35 países con su forma real (siluetas simplificadas en dominio/juegos/mapaAmericaGeometria.js).
// Ubicar países, reconocer su subregión y conocer su capital. El docente elige el modo, el nivel y las rondas.
// { tipo: "mapa-america", titulo?, instruccion?, modo?: "mixto"|"ubicar"|"subregion"|"capital", nivel?: "facil"|"medio"|"dificil", rondas?: 3..15 }
// Los países pueden tocarse todos; el nivel solo limita cuáles se preguntan. Las islas pequeñas llevan un punto para poder tocarlas.

const LEYENDA_Y = ALTO_AMERICA + 8;
const ALTO_TOTAL = ALTO_AMERICA + 40;

function Mapa({ ronda, ctx }) {
  const ubicar = ronda.tipo === 'ubicar';
  const jugando = ubicar && !ctx.resuelta;
  return (
    <svg viewBox={`0 0 ${ANCHO_AMERICA} ${ALTO_TOTAL}`} className="mj-svg" role={jugando ? 'group' : 'img'} aria-label="Mapa de los países de América">
      {PAISES.map((p) => {
        const g = GEOMETRIA_AMERICA[p.id];
        const objetivo = p.id === ronda.pais;
        const mala = ubicar && ctx.probadas.includes(p.id);
        const stroke = ctx.resuelta && objetivo ? '#10b981' : mala ? '#ef4444' : !ubicar && objetivo ? '#facc15' : 'var(--mj-tinta)';
        const resaltado = (ctx.resuelta && objetivo) || mala || (!ubicar && objetivo);
        const interaccion = jugando ? {
          role: 'button', tabIndex: 0, 'aria-label': p.nombre, style: { cursor: 'pointer' },
          onClick: () => !mala && ctx.responder(p.id),
          onKeyDown: (e) => { if (e.key === ' ' || e.key === 'Enter') { e.preventDefault(); e.stopPropagation(); if (!mala) ctx.responder(p.id); } },
        } : {};
        return (
          <g key={p.id}>
            <path d={g.d} fill={COLOR_SUBREGION[p.subregion]} stroke={stroke} strokeWidth={resaltado ? 3 : 0.8} strokeLinejoin="round" {...interaccion} />
            {g.pequeno && <circle cx={g.cx} cy={g.cy} r={resaltado ? 8 : 6.5} fill={COLOR_SUBREGION[p.subregion]} stroke={stroke} strokeWidth={resaltado ? 3 : 1.2} {...(jugando ? { ...interaccion, tabIndex: -1, role: undefined, 'aria-label': undefined } : {})} />}
            {mala && <text x={g.cx} y={g.cy} textAnchor="middle" dominantBaseline="central" fontSize="22" fontWeight="900" fill="#7f1d1d" pointerEvents="none">✗</text>}
            {ctx.resuelta && objetivo && (
              <text x={g.cx} y={g.cy - (g.pequeno ? 14 : 0)} textAnchor="middle" dominantBaseline="central" fontSize="17" fontWeight="900" fill="#0f172a" stroke="#fff" strokeWidth="3.5" paintOrder="stroke" pointerEvents="none">{p.nombre}</text>
            )}
          </g>
        );
      })}
      {Object.entries(SUBREGIONES).map(([k, nombre], i) => (
        <g key={k}>
          <rect x={i * 150 + 10} y={LEYENDA_Y} width="18" height="18" rx="4" fill={COLOR_SUBREGION[k]} />
          <text x={i * 150 + 36} y={LEYENDA_Y + 10} dominantBaseline="central" fontSize="16" className="mj-txt">{nombre}</text>
        </g>
      ))}
    </svg>
  );
}

function Ronda({ ronda, ctx }) {
  const p = porId(ronda.pais);
  const items = ronda.tipo === 'subregion' ? ronda.opciones.map((k, i) => ({ contenido: SUBREGIONES[k], aria: `Opción ${i + 1}: ${SUBREGIONES[k]}` })) : ronda.tipo === 'capital' ? ronda.opciones.map((o, i) => ({ contenido: o, aria: `Opción ${i + 1}: ${o}` })) : [];
  return (
    <EscenaJuego ctx={ctx} escena={<Mapa ronda={ronda} ctx={ctx} />} ratio={ANCHO_AMERICA / ALTO_TOTAL} max="32rem"
      ayuda={ronda.tipo === 'ubicar' ? 'Toca el país en el mapa.' : 'El país tiene borde amarillo.'}>
      {ronda.tipo === 'ubicar' ? (
        <Marcado nota="Toca su país en el mapa"><span style={{ fontSize: '1.5rem' }}>{p.nombre}</span></Marcado>
      ) : (
        <>
          <Opciones ctx={ctx} texto items={items} columnas={ronda.tipo === 'subregion' ? 2 : 1} />
          <PistaTeclado ctx={ctx}>Teclas 1 a {items.length}</PistaTeclado>
        </>
      )}
    </EscenaJuego>
  );
}

export default function MapaAmerica({ actividad, onComplete }) {
  const cfg = configDe(actividad);
  const juego = {
    icono: Globe2,
    color: '#0f766e',
    clase: 'mj-america',
    estilos: TEMA,
    titulo: actividad.titulo || 'Mapa de América',
    instruccion: actividad.instruccion || 'Ubica los países de América, descubre en qué parte están y aprende sus capitales.',
    reglas: [`${cfg.rondas} rondas`, `${INTENTOS_RONDA} intentos por ronda`, MODOS[cfg.modo]],
    generar: () => generarPartida(cfg),
    Ronda,
    evaluar: evaluarRespuesta,
    pista: pistaRonda,
    explicacion: explicacionRonda,
    pregunta: (r) => r.pregunta,
    correcta: (r) => (r.tipo === 'ubicar' ? r.pais : r.correcta),
    detalle: { modo: cfg.modo, nivel: cfg.nivel },
  };
  return <MarcoRondas juego={juego} onComplete={onComplete} />;
}
