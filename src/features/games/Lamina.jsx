import MarcoRondas, { EscenaJuego, Marcado, Opciones, PistaTeclado } from './MarcoRondas.jsx';
import { PALETAS, cssRondasInfantil } from './marcoInfantil.js';
import { INTENTOS_RONDA } from '../../dominio/juegos/laminaLogica.js';

// Pantalla común de las láminas (planta, sistema solar, esqueleto, célula…). Cada lámina da su lógica (`crearLamina`)
// y su dibujo: { ancho, alto, max, fondo: [{ d, fill, stroke, w }], estructuras: [{ d, color, w, dash? }],
//   partes: { id: { cx, cy, colores: [claro, oscuro], principal: { d, evenodd?, tubo? }, zona?, detalles: [{ d, color, w, fill? }] } }, fade? }
// Las partes se dibujan en el orden de `lamina.items`; todas se pueden tocar en cualquier nivel.

function partirNombre(n) {
  const palabras = n.split(' ');
  if (palabras.length < 3) return [n];
  const m = Math.ceil(palabras.length / 2);
  return [palabras.slice(0, m).join(' '), palabras.slice(m).join(' ')];
}

function Dibujo({ lamina, ronda, ctx }) {
  const D = lamina.dibujo;
  const ubicar = ronda.tipo === 'ubicar';
  const jugando = ubicar && !ctx.resuelta;
  const pref = lamina.prefijo;
  return (
    <svg viewBox={`0 0 ${D.ancho} ${D.alto}`} className="mj-svg" role={jugando ? 'group' : 'img'} aria-label={lamina.etiqueta}>
      <defs>
        {(D.degradados || []).map((g) => (
          <linearGradient key={g.id} id={`${pref}-${g.id}`} x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor={g.de} /><stop offset="1" stopColor={g.a} /></linearGradient>
        ))}
        <linearGradient id={`${pref}-fade`} x1="0" y1="0" x2="0" y2="1"><stop offset="0" style={{ stopColor: 'var(--mj-lienzo)', stopOpacity: 0 }} /><stop offset="1" style={{ stopColor: 'var(--mj-lienzo)', stopOpacity: 1 }} /></linearGradient>
        {lamina.items.map((o) => (
          <radialGradient key={o.id} id={`${pref}-${o.id}`} cx="0.4" cy="0.35" r="0.8"><stop offset="0" stopColor={D.partes[o.id].colores[0]} /><stop offset="1" stopColor={D.partes[o.id].colores[1]} /></radialGradient>
        ))}
      </defs>
      {(D.fondo || []).map((f, i) => <path key={i} d={f.d} fill={f.fill ? (f.fill.startsWith('@') ? `url(#${pref}-${f.fill.slice(1)})` : f.fill) : 'none'} stroke={f.stroke || 'none'} strokeWidth={f.w || 0} strokeLinejoin="round" strokeLinecap="round" strokeDasharray={f.dash} fillRule={f.evenodd ? 'evenodd' : undefined} />)}
      {(D.estructuras || []).map((e, i) => <path key={i} d={e.d} fill={e.fill || 'none'} stroke={e.color} strokeWidth={e.w} strokeLinecap="round" strokeLinejoin="round" strokeDasharray={e.dash} />)}
      {lamina.items.map((o) => {
        const g = D.partes[o.id];
        const objetivo = o.id === ronda.parte;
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
            {g.zona && (typeof g.zona === 'string'
              ? <path d={g.zona} fill="rgba(0,0,0,0.001)" stroke="none" />
              : <path d={g.zona.d} fill="none" stroke="rgba(0,0,0,0.001)" strokeWidth={g.zona.w} strokeLinecap="round" />)}
            {tubo ? (
              <>
                <path d={g.principal.d} fill="none" stroke={contorno || g.borde || 'rgba(15,23,42,.6)'} strokeWidth={tubo + (resaltado ? 7 : 2.5)} strokeLinecap="round" strokeLinejoin="round" />
                <path d={g.principal.d} fill="none" stroke={`url(#${pref}-${o.id})`} strokeWidth={tubo} strokeLinecap="round" strokeLinejoin="round" />
              </>
            ) : (
              <path d={g.principal.d} fill={`url(#${pref}-${o.id})`} fillRule={g.principal.evenodd ? 'evenodd' : 'nonzero'} stroke={contorno || g.borde || 'rgba(15,23,42,.55)'} strokeWidth={resaltado ? 4 : 1.2} strokeLinejoin="round" />
            )}
            {(g.detalles || []).map((t, i) => <path key={i} d={t.d} fill={t.fill || 'none'} stroke={t.color || 'none'} strokeWidth={t.w || 0} strokeLinecap="round" strokeLinejoin="round" pointerEvents="none" />)}
            {mala && <text x={g.cx} y={g.cy} textAnchor="middle" dominantBaseline="central" fontSize={D.fuente * 1.7} fontWeight="900" fill="#7f1d1d" stroke="#fff" strokeWidth="3" paintOrder="stroke" pointerEvents="none">✗</text>}
            {ctx.resuelta && objetivo && lineas.map((t, k) => (
              <text key={k} x={g.cx} y={(g.ey ?? g.cy) + (k - (lineas.length - 1) / 2) * D.fuente * 1.15} textAnchor="middle" dominantBaseline="central" fontSize={D.fuente} fontWeight="900" fill="#0f172a" stroke="#fff" strokeWidth="3.5" paintOrder="stroke" pointerEvents="none">{t}</text>
            ))}
          </g>
        );
      })}
      {D.fade && <rect x="0" y={D.fade} width={D.ancho} height={D.alto - D.fade} fill={`url(#${pref}-fade)`} pointerEvents="none" />}
    </svg>
  );
}

function Ronda({ ronda, ctx, lamina }) {
  const it = lamina.porId(ronda.parte);
  const items = ronda.tipo === 'grupo'
    ? ronda.opciones.map((k, i) => ({ contenido: lamina.grupos[k], aria: `Opción ${i + 1}: ${lamina.grupos[k]}` }))
    : ronda.tipo === 'dato' ? ronda.opciones.map((t, i) => ({ contenido: t, aria: `Opción ${i + 1}: ${t}` })) : [];
  const D = lamina.dibujo;
  return (
    <EscenaJuego ctx={ctx} escena={<Dibujo lamina={lamina} ronda={ronda} ctx={ctx} />} ratio={D.ancho / D.alto} max={D.max}
      ayuda={ronda.tipo === 'ubicar' ? 'Toca la parte en el dibujo.' : 'La parte tiene borde amarillo.'}>
      {ronda.tipo === 'ubicar' ? (
        <Marcado nota="Toca su lugar en el dibujo"><span style={{ fontSize: '1.5rem' }}>{it.nombre}</span></Marcado>
      ) : (
        <>
          <Opciones ctx={ctx} texto items={items} columnas={1} />
          <PistaTeclado ctx={ctx}>Teclas 1 a {items.length}</PistaTeclado>
        </>
      )}
    </EscenaJuego>
  );
}

// Paleta infantil de cada lámina (por su color): célula violeta, planta verde, sistema solar naranja.
// El sistema solar se dibuja sobre una franja de espacio: el recuadro toma ese mismo color para que no quede un marco blanco.
const ESPACIO = '.mj.mj-lam-so .mj-figura, :root.oscuro .mj.mj-lam-so .mj-figura { background: #0b1120; --mj-lienzo: #0b1120; }';
const PALETA_LAMINA = { '#7c3aed': 'violeta', '#15803d': 'verde', '#c2410c': 'naranja' };

/** `lamina` = { ...crearLamina(def), dibujo, prefijo, etiqueta, icono, color, titulo, instruccion } */
export default function JuegoLamina({ lamina, actividad, onComplete }) {
  const cfg = lamina.configDe(actividad);
  const juego = {
    icono: lamina.icono,
    color: lamina.color,
    clase: `mj-lam-${lamina.prefijo}`,
    estilos: cssRondasInfantil(`mj-lam-${lamina.prefijo}`, PALETAS[PALETA_LAMINA[lamina.color] || 'indigo']) + (lamina.prefijo === 'so' ? ESPACIO : ''),
    titulo: actividad.titulo || lamina.titulo,
    instruccion: actividad.instruccion || lamina.instruccion,
    reglas: [`${cfg.rondas} rondas`, `${INTENTOS_RONDA} intentos por ronda`, lamina.MODOS[cfg.modo]],
    generar: () => lamina.generarPartida(cfg),
    Ronda: (props) => <Ronda {...props} lamina={lamina} />,
    evaluar: lamina.evaluarRespuesta,
    pista: lamina.pistaRonda,
    explicacion: lamina.explicacionRonda,
    pregunta: (r) => r.pregunta,
    correcta: (r) => (r.tipo === 'ubicar' ? r.parte : r.correcta),
    detalle: { modo: cfg.modo, nivel: cfg.nivel },
  };
  return <MarcoRondas juego={juego} onComplete={onComplete} />;
}
