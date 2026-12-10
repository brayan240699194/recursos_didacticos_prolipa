import { HeartPulse } from 'lucide-react';
import MarcoRondas, { EscenaJuego, Marcado, Opciones, PistaTeclado } from './MarcoRondas.jsx';
import { INTENTOS_RONDA, MODOS, ORGANOS, SISTEMAS, configDe, evaluarRespuesta, explicacionRonda, generarPartida, pistaRonda, porId } from '../../dominio/juegos/organosLogica.js';
import { ALTO_CUERPO, ANCHO_CUERPO, ESTRUCTURAS, ORGANOS_DIBUJO, SILUETA } from '../../dominio/juegos/organosGeometria.js';

// Cuerpo humano: nueve órganos dibujados en un cuerpo. Ubicar órganos, saber para qué sirven y a qué sistema pertenecen.
// { tipo: "cuerpo-organos", titulo?, instruccion?, modo?: "mixto"|"ubicar"|"funcion"|"sistema", nivel?: "facil"|"medio"|"dificil", rondas?: 3..15 }
// Se pueden tocar todos los órganos; el nivel solo limita cuáles se preguntan.

function partirNombre(n) {
  const palabras = n.split(' ');
  if (palabras.length < 3) return [n];
  const m = Math.ceil(palabras.length / 2);
  return [palabras.slice(0, m).join(' '), palabras.slice(m).join(' ')];
}

function Cuerpo({ ronda, ctx }) {
  const ubicar = ronda.tipo === 'ubicar';
  const jugando = ubicar && !ctx.resuelta;
  return (
    <svg viewBox={`0 0 ${ANCHO_CUERPO} ${ALTO_CUERPO}`} className="mj-svg" role={jugando ? 'group' : 'img'} aria-label="Lámina del cuerpo humano con sus órganos">
      <defs>
        <linearGradient id="cuerpo-piel" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#fbe3cf" /><stop offset="1" stopColor="#f2c9a8" /></linearGradient>
        <linearGradient id="cuerpo-fade" x1="0" y1="0" x2="0" y2="1"><stop offset="0" style={{ stopColor: 'var(--mj-lienzo)', stopOpacity: 0 }} /><stop offset="1" style={{ stopColor: 'var(--mj-lienzo)', stopOpacity: 1 }} /></linearGradient>
        {ORGANOS.map((o) => (
          <radialGradient key={o.id} id={`org-${o.id}`} cx="0.4" cy="0.35" r="0.8"><stop offset="0" stopColor={ORGANOS_DIBUJO[o.id].colores[0]} /><stop offset="1" stopColor={ORGANOS_DIBUJO[o.id].colores[1]} /></radialGradient>
        ))}
      </defs>
      <path d={SILUETA.cuerpo} fill="url(#cuerpo-piel)" stroke="#c9946c" strokeWidth="2" strokeLinejoin="round" />
      <path d={SILUETA.cabeza} fill="url(#cuerpo-piel)" stroke="#c9946c" strokeWidth="2" />
      {ESTRUCTURAS.map((e, i) => <path key={i} d={e.d} fill="none" stroke={e.color} strokeWidth={e.w} strokeLinecap="round" strokeLinejoin="round" />)}
      {ORGANOS.map((o) => {
        const g = ORGANOS_DIBUJO[o.id];
        const objetivo = o.id === ronda.organo;
        const mala = ubicar && ctx.probadas.includes(o.id);
        const contorno = ctx.resuelta && objetivo ? '#10b981' : mala ? '#ef4444' : !ubicar && objetivo ? '#facc15' : null;
        const resaltado = !!contorno;
        const tubo = g.principal.tubo;
        const lineas = partirNombre(o.nombre);
        return (
          <g key={o.id}
            {...(jugando ? {
              role: 'button', tabIndex: 0, 'aria-label': o.nombre, style: { cursor: 'pointer' },
              onClick: () => !mala && ctx.responder(o.id),
              onKeyDown: (e) => { if (e.key === ' ' || e.key === 'Enter') { e.preventDefault(); e.stopPropagation(); if (!mala) ctx.responder(o.id); } },
            } : {})}>
            {tubo ? (
              <>
                <path d={g.principal.d} fill="none" stroke={contorno || '#7c4a1d'} strokeWidth={tubo + (resaltado ? 7 : 2.5)} strokeLinecap="round" strokeLinejoin="round" />
                <path d={g.principal.d} fill="none" stroke={`url(#org-${o.id})`} strokeWidth={tubo} strokeLinecap="round" strokeLinejoin="round" />
              </>
            ) : (
              <path d={g.principal.d} fill={`url(#org-${o.id})`} stroke={contorno || 'rgba(15,23,42,.55)'} strokeWidth={resaltado ? 4 : 1.2} strokeLinejoin="round" />
            )}
            {g.detalles.map((t, i) => <path key={i} d={t.d} fill={t.fill || 'none'} stroke={t.color} strokeWidth={t.w} strokeLinecap="round" strokeLinejoin="round" pointerEvents="none" />)}
            {mala && <text x={g.cx} y={g.cy} textAnchor="middle" dominantBaseline="central" fontSize="24" fontWeight="900" fill="#7f1d1d" stroke="#fff" strokeWidth="3" paintOrder="stroke" pointerEvents="none">✗</text>}
            {ctx.resuelta && objetivo && lineas.map((t, k) => (
              <text key={k} x={g.cx} y={g.cy + (k - (lineas.length - 1) / 2) * 15} textAnchor="middle" dominantBaseline="central" fontSize="13" fontWeight="900" fill="#0f172a" stroke="#fff" strokeWidth="3.5" paintOrder="stroke" pointerEvents="none">{t}</text>
            ))}
          </g>
        );
      })}
      <rect x="0" y="330" width={ANCHO_CUERPO} height="50" fill="url(#cuerpo-fade)" pointerEvents="none" />
    </svg>
  );
}

function Ronda({ ronda, ctx }) {
  const o = porId(ronda.organo);
  const items = ronda.tipo === 'sistema'
    ? ronda.opciones.map((k, i) => ({ contenido: SISTEMAS[k], aria: `Opción ${i + 1}: ${SISTEMAS[k]}` }))
    : ronda.tipo === 'funcion' ? ronda.opciones.map((t, i) => ({ contenido: t, aria: `Opción ${i + 1}: ${t}` })) : [];
  return (
    <EscenaJuego ctx={ctx} escena={<Cuerpo ronda={ronda} ctx={ctx} />} ratio={ANCHO_CUERPO / ALTO_CUERPO} max="22rem"
      ayuda={ronda.tipo === 'ubicar' ? 'Toca el órgano en el dibujo.' : 'El órgano tiene borde amarillo.'}>
      {ronda.tipo === 'ubicar' ? (
        <Marcado nota="Toca su lugar en el cuerpo"><span style={{ fontSize: '1.5rem' }}>{o.nombre}</span></Marcado>
      ) : (
        <>
          <Opciones ctx={ctx} texto items={items} columnas={1} />
          <PistaTeclado ctx={ctx}>Teclas 1 a {items.length}</PistaTeclado>
        </>
      )}
    </EscenaJuego>
  );
}

export default function CuerpoOrganos({ actividad, onComplete }) {
  const cfg = configDe(actividad);
  const juego = {
    icono: HeartPulse,
    color: '#be123c',
    titulo: actividad.titulo || 'Cuerpo humano',
    instruccion: actividad.instruccion || 'Ubica los órganos, descubre para qué sirven y a qué sistema pertenecen.',
    reglas: [`${cfg.rondas} rondas`, `${INTENTOS_RONDA} intentos por ronda`, MODOS[cfg.modo]],
    generar: () => generarPartida(cfg),
    Ronda,
    evaluar: evaluarRespuesta,
    pista: pistaRonda,
    explicacion: explicacionRonda,
    pregunta: (r) => r.pregunta,
    correcta: (r) => (r.tipo === 'ubicar' ? r.organo : r.correcta),
    detalle: { modo: cfg.modo, nivel: cfg.nivel },
  };
  return <MarcoRondas juego={juego} onComplete={onComplete} />;
}
