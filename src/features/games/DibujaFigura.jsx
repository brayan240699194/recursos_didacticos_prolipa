import { useCallback, useEffect, useRef, useState } from 'react';
import { ArrowRight, Download, Eraser, PaintBucket, Palette, Pencil, Shapes, Trash2, Undo2 } from 'lucide-react';
import Boton from '../../ui/componentes/Boton.jsx';
import MarcoRondas, { Comprobar } from './MarcoRondas.jsx';
import { AvanceAuto } from './comun.jsx';
import { enModoEvaluacion } from '../../dominio/comun/modoEvaluacion.js';
import {
  FIGURAS,
  INTENTOS_RONDA,
  MODOS,
  CONSIGNA_LIBRE,
  configDibujo,
  evaluarDibujo,
  explicacionDibujo,
  generarRondas,
  pistaDibujo,
  plantilla,
  reconocerFigura,
  rellenar,
} from '../../dominio/juegos/dibujoLogica.js';

// «Dibuja la figura»: una hoja en blanco para dibujar y colorear con el dedo o el mouse.
// - dibujar: «Dibuja un triángulo» → el reconocedor geométrico (dominio/juegos/dibujoLogica.js) dice qué figura es.
// - completar: falta un lado (o un cuarto del círculo) → se dibuja de un punto naranja al otro.
// - libre: consignas del docente («Dibuja tu familia»), sin validación; se puede guardar como PNG.
// El reconocimiento usa solo los trazos del lápiz (guardados como puntos 0..100, aparte de los píxeles):
// el color, el bote de pintura y el borrador de píxeles no lo afectan (el borrador sí quita puntos del lápiz).
// { tipo: "dibuja-figura", modo?: "mixto"|"dibujar"|"completar"|"libre", figuras?: [ids], rondas?: 3..15, consignas?: [textos] }

const TAM = 800; // resolución interna del lienzo (cuadrado); se escala con el contenedor
const ESCALA = TAM / 100; // coordenadas del reconocedor: 0..100
// Paleta multicolor (15 colores) + «Más colores» (selector libre del sistema).
const COLORES = [
  ['#111827', 'Negro'],
  ['#6b7280', 'Gris'],
  ['#ffffff', 'Blanco'],
  ['#92400e', 'Café'],
  ['#fdba74', 'Durazno'],
  ['#ef4444', 'Rojo'],
  ['#ec4899', 'Rosado'],
  ['#f97316', 'Naranja'],
  ['#facc15', 'Amarillo'],
  ['#84cc16', 'Verde limón'],
  ['#16a34a', 'Verde'],
  ['#14b8a6', 'Turquesa'],
  ['#38bdf8', 'Celeste'],
  ['#2563eb', 'Azul'],
  ['#a855f7', 'Morado'],
];
const ARCOIRIS = 'conic-gradient(#ef4444, #f97316, #facc15, #22c55e, #38bdf8, #6366f1, #a855f7, #ec4899, #ef4444)';
const GROSORES = [
  [6, 'Fino'],
  [14, 'Medio'],
  [28, 'Grueso'],
];
const MAX_HISTORIAL = 12;
const BLANCO = '#ffffff';
const LINEA_BASE = '#334155';

const aRgb = (hex) => [1, 3, 5].map((k) => parseInt(hex.slice(k, k + 2), 16));

/** Dibuja en el lienzo la parte visible de la figura a completar (forma parte del dibujo: limita el bote). */
function pintarBase(g, ronda) {
  g.fillStyle = BLANCO;
  g.fillRect(0, 0, TAM, TAM);
  const inc = ronda.tipo === 'completar' ? ronda.incompleta : null;
  if (!inc) return;
  g.strokeStyle = LINEA_BASE;
  g.lineWidth = 8;
  g.lineCap = 'round';
  g.lineJoin = 'round';
  g.beginPath();
  inc.visible.forEach((p, k) => (k ? g.lineTo(p.x * ESCALA, p.y * ESCALA) : g.moveTo(p.x * ESCALA, p.y * ESCALA)));
  g.stroke();
}

/** Quita del lápiz los puntos que tocó el borrador (parte los trazos). */
function borrarPuntos(trazos, p, radio) {
  const out = [];
  for (const t of trazos) {
    let actual = [];
    for (const q of t) {
      if (Math.hypot(q.x - p.x, q.y - p.y) <= radio) {
        if (actual.length >= 2) out.push(actual);
        actual = [];
      } else actual.push(q);
    }
    if (actual.length >= 2) out.push(actual);
  }
  return out;
}

const puntosSvg = (ps) => ps.map((p) => `${p.x.toFixed(1)},${p.y.toFixed(1)}`).join(' ');

/** La figura «limpia» en verde sobre el dibujo: la reconocida (al acertar) o la modelo (al revelar). */
function FiguraLimpia({ ronda, reconocida, ok }) {
  const comun = { fill: 'none', stroke: '#16a34a', strokeWidth: 1.3, strokeLinecap: 'round', strokeLinejoin: 'round', pathLength: 1, className: 'df-traza' };
  if (ronda.tipo === 'completar') return <polyline points={puntosSvg(ronda.incompleta.falta)} {...comun} strokeWidth={1.8} />;
  const f = ok && reconocida?.id ? reconocida : plantilla(ronda.figura);
  if (f.centro) return <circle cx={f.centro.x} cy={f.centro.y} r={f.radio} {...comun} />;
  if (ronda.figura === 'linea' || f.tipo === 'linea') return <polyline points={puntosSvg(f.vertices)} {...comun} />;
  return <polygon points={puntosSvg(f.vertices)} {...comun} />;
}

function Herramienta({ activa, onClick, etiqueta, children, deshabilitada = false }) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={deshabilitada}
      aria-pressed={activa === undefined ? undefined : activa}
      aria-label={etiqueta}
      title={etiqueta}
      className={`df-herr flex min-h-11 flex-1 flex-col items-center justify-center gap-0.5 rounded-xl px-1 py-1 text-[10px] leading-none font-extrabold transition disabled:opacity-40 ${activa ? 'df-activa bg-[#7c3aed] text-[#ffffff] shadow' : 'bg-slate-100 text-tinta'}`}
    >
      {children}
      <span className="max-[380px]:hidden">{etiqueta}</span>
    </button>
  );
}

function Ronda({ ronda, ctx }) {
  const lienzo = useRef(null);
  const trazos = useRef([]); // trazos del lápiz (0..100) para el reconocedor
  const actual = useRef(null); // { id, herramienta, ultimo, puntos }
  const historial = useRef([]);
  const [herramienta, setHerramienta] = useState('lapiz');
  const [color, setColor] = useState(COLORES[0][0]);
  const [grosor, setGrosor] = useState(GROSORES[1][0]);
  const [hayLapiz, setHayLapiz] = useState(false);
  const [hayAlgo, setHayAlgo] = useState(false);
  const [puedeDeshacer, setPuedeDeshacer] = useState(false);
  const [reconocida, setReconocida] = useState(null);
  const libre = ronda.tipo === 'libre';

  const g = () => lienzo.current?.getContext('2d', { willReadFrequently: true });

  const sincronizar = useCallback(() => {
    setHayLapiz(trazos.current.some((t) => t.length >= 2));
    setPuedeDeshacer(historial.current.length > 0);
  }, []);

  const limpiar = useCallback(() => {
    const c = g();
    if (!c) return;
    pintarBase(c, ronda);
    trazos.current = [];
    historial.current = [];
    setHayAlgo(false);
    sincronizar();
  }, [ronda, sincronizar]);

  useEffect(() => {
    limpiar();
  }, [limpiar]);

  // Tras un intento fallido, la hoja se limpia para volver a dibujar (la pista queda arriba).
  useEffect(() => {
    if (ctx.intento > 1 && !ctx.resuelta) limpiar();
  }, [ctx.intento]); // eslint-disable-line react-hooks/exhaustive-deps

  const guardarHistorial = () => {
    const c = g();
    historial.current.push({ img: c.getImageData(0, 0, TAM, TAM), trazos: trazos.current.map((t) => [...t]) });
    if (historial.current.length > MAX_HISTORIAL) historial.current.shift();
  };

  const deshacer = useCallback(() => {
    const previo = historial.current.pop();
    if (!previo) return;
    g().putImageData(previo.img, 0, 0);
    trazos.current = previo.trazos;
    sincronizar();
  }, [sincronizar]);

  const borrarTodo = () => {
    guardarHistorial();
    const c = g();
    pintarBase(c, ronda);
    trazos.current = [];
    sincronizar();
  };

  // Ctrl+Z deshace
  useEffect(() => {
    const tecla = (e) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z') {
        e.preventDefault();
        deshacer();
      }
    };
    window.addEventListener('keydown', tecla);
    return () => window.removeEventListener('keydown', tecla);
  }, [deshacer]);

  const punto = (e) => {
    const r = lienzo.current.getBoundingClientRect();
    return { x: ((e.clientX - r.left) / r.width) * TAM, y: ((e.clientY - r.top) / r.height) * TAM };
  };

  const alBajar = (e) => {
    if (actual.current || (e.pointerType === 'mouse' && e.button !== 0)) return;
    e.preventDefault();
    const p = punto(e);
    const c = g();
    guardarHistorial();
    setHayAlgo(true);
    if (herramienta === 'bote') {
      const img = c.getImageData(0, 0, TAM, TAM);
      if (rellenar(img.data, TAM, TAM, p.x, p.y, aRgb(color))) c.putImageData(img, 0, 0);
      else historial.current.pop();
      sincronizar();
      return;
    }
    e.currentTarget.setPointerCapture?.(e.pointerId);
    actual.current = { id: e.pointerId, herramienta, ultimo: p, puntos: [{ x: p.x / ESCALA, y: p.y / ESCALA }] };
    const borrador = herramienta === 'borrador';
    c.strokeStyle = borrador ? BLANCO : color;
    c.fillStyle = c.strokeStyle;
    c.lineWidth = borrador ? grosor * 2.5 : grosor;
    c.lineCap = 'round';
    c.lineJoin = 'round';
    c.beginPath();
    c.arc(p.x, p.y, c.lineWidth / 2, 0, Math.PI * 2);
    c.fill();
    if (borrador) trazos.current = borrarPuntos(trazos.current, actual.current.puntos[0], (grosor * 1.25) / ESCALA + 1);
  };

  const alMover = (e) => {
    const a = actual.current;
    if (!a || a.id !== e.pointerId) return;
    const c = g();
    const eventos = e.nativeEvent.getCoalescedEvents?.() || [e.nativeEvent];
    for (const ev of eventos.length ? eventos : [e.nativeEvent]) {
      const p = punto(ev);
      c.beginPath();
      c.moveTo(a.ultimo.x, a.ultimo.y);
      c.lineTo(p.x, p.y);
      c.stroke();
      a.ultimo = p;
      const q = { x: p.x / ESCALA, y: p.y / ESCALA };
      if (a.herramienta === 'borrador') trazos.current = borrarPuntos(trazos.current, q, (grosor * 1.25) / ESCALA + 1);
      else a.puntos.push(q);
    }
  };

  const alSoltar = (e) => {
    const a = actual.current;
    if (!a || a.id !== e.pointerId) return;
    actual.current = null;
    if (a.herramienta === 'lapiz' && a.puntos.length >= 2) trazos.current = [...trazos.current, a.puntos];
    sincronizar();
  };

  const listo = () => {
    if (libre) return ctx.responder('libre');
    const t = trazos.current.map((x) => [...x]);
    if (ronda.tipo === 'dibujar') setReconocida(reconocerFigura(t));
    ctx.responder(t);
  };

  const guardarPng = () => {
    lienzo.current?.toBlob((b) => {
      if (!b) return;
      const url = URL.createObjectURL(b);
      const enlace = document.createElement('a');
      enlace.href = url;
      enlace.download = 'mi-dibujo.png';
      document.body.appendChild(enlace);
      enlace.click();
      enlace.remove();
      setTimeout(() => URL.revokeObjectURL(url), 2000);
    }, 'image/png');
  };

  const f = FIGURAS[ronda.figura];
  const r = ctx.resultado;
  const mostrarLimpia = !libre && ctx.resuelta && (ctx.ok || ctx.revelada);
  const titulo = !ctx.resuelta
    ? null
    : libre
      ? '¡Terminaste tu dibujo! Sigue coloreando o guárdalo.'
      : ctx.ok
        ? `${ronda.tipo === 'completar' ? '¡Completaste' : '¡Es'} ${f.articulo}! Coloréalo si quieres.`
        : `Mira en verde cómo era ${f.articulo}. Puedes colorearlo igual.`;
  const ayuda = libre
    ? 'Dibuja, colorea con el bote y toca «Terminé».'
    : ronda.tipo === 'completar'
      ? 'Une los dos puntos naranjas con el lápiz.'
      : 'Dibuja con el lápiz y toca «Listo». Puedes usar varios trazos.';

  return (
    <div className="mj-escena" style={{ '--reservado': '20.5rem' }}>
      <div className="mj-lado">
        <div className="escenario" style={{ '--ratio': 1, '--max': '34rem' }}>
          <div className={`df-hoja relative aspect-square max-h-full w-full overflow-hidden rounded-3xl border-2 border-[#cbd5e1] bg-[#ffffff] ${ctx.ok ? 'mj-celebra' : ''}`}>
            <canvas
              ref={lienzo}
              width={TAM}
              height={TAM}
              role="img"
              aria-label={`Hoja para dibujar. ${ronda.pregunta}`}
              className={`absolute inset-0 block size-full touch-none select-none ${herramienta === 'bote' ? 'cursor-cell' : 'cursor-crosshair'}`}
              onPointerDown={alBajar}
              onPointerMove={alMover}
              onPointerUp={alSoltar}
              onPointerCancel={alSoltar}
              onContextMenu={(e) => e.preventDefault()}
            />
            <svg viewBox="0 0 100 100" className="pointer-events-none absolute inset-0 size-full" aria-hidden="true">
              {ronda.tipo === 'completar' && !ctx.resuelta &&
                ronda.incompleta.extremos.map((p, k) => <circle key={k} cx={p.x} cy={p.y} r="2.6" fill="#f97316" stroke="#ffffff" strokeWidth=".8" className="df-pulso" />)}
              {mostrarLimpia && <FiguraLimpia ronda={ronda} reconocida={reconocida} ok={ctx.ok} />}
            </svg>
          </div>
        </div>
      </div>

      <div className="mj-panel">
        {ctx.resuelta ? (
          <div className="mj-entra flex flex-col gap-1">
            <p role="status" aria-live="assertive" className={`text-center text-base leading-tight font-black ${ctx.ok ? 'mj-verde' : 'mj-rojo'}`}>
              {titulo}
            </p>
            {!libre && (
              <>
                {ctx.ok && <p className="text-center text-sm font-bold text-suave">{r.texto}</p>}
                <p className="mj-explica rounded-xl p-2 text-center text-sm font-bold">{r.explicacion}</p>
              </>
            )}
          </div>
        ) : (
          <p role="status" aria-live="assertive" className={`mj-estado font-black ${ctx.aviso ? 'mj-rojo' : 'text-suave max-sm:sr-only'}`}>
            {ctx.aviso || ayuda}
          </p>
        )}

        {/* Barra de herramientas */}
        <div className="df-barra flex flex-col gap-2 rounded-2xl border border-borde bg-superficie p-2">
          <div className="df-herramientas flex gap-1.5">
            <Herramienta activa={herramienta === 'lapiz'} onClick={() => setHerramienta('lapiz')} etiqueta="Lápiz">
              <Pencil className="size-5" aria-hidden="true" />
            </Herramienta>
            <Herramienta activa={herramienta === 'bote'} onClick={() => setHerramienta('bote')} etiqueta="Pintar">
              <PaintBucket className="size-5" aria-hidden="true" />
            </Herramienta>
            <Herramienta activa={herramienta === 'borrador'} onClick={() => setHerramienta('borrador')} etiqueta="Borrador">
              <Eraser className="size-5" aria-hidden="true" />
            </Herramienta>
            <Herramienta onClick={deshacer} etiqueta="Deshacer" deshabilitada={!puedeDeshacer}>
              <Undo2 className="size-5" aria-hidden="true" />
            </Herramienta>
            <Herramienta onClick={borrarTodo} etiqueta="Borrar todo" deshabilitada={!hayAlgo}>
              <Trash2 className="size-5" aria-hidden="true" />
            </Herramienta>
            <span className="mx-0.5 w-px self-stretch bg-borde" aria-hidden="true" />
            <div className="df-grosores flex flex-[1.6] items-center gap-1" role="radiogroup" aria-label="Grosor">
              {GROSORES.map(([px, nombre]) => (
                <button
                  key={px}
                  type="button"
                  role="radio"
                  aria-checked={grosor === px}
                  aria-label={`Grosor ${nombre.toLowerCase()}`}
                  title={nombre}
                  onClick={() => setGrosor(px)}
                  className={`df-grosor flex h-10 min-w-0 flex-1 items-center justify-center rounded-xl transition ${grosor === px ? 'bg-[#ede9fe] ring-2 ring-[#7c3aed]' : 'bg-slate-100'}`}
                >
                  <span className="rounded-full" style={{ width: px / 2 + 3, height: px / 2 + 3, background: herramienta === 'borrador' ? '#94a3b8' : color }} />
                </button>
              ))}
            </div>
          </div>
          <div className="grid grid-cols-8 justify-items-center gap-1" role="radiogroup" aria-label="Color">
            {COLORES.map(([hex, nombre]) => (
              <button
                key={hex}
                type="button"
                role="radio"
                aria-checked={color === hex}
                aria-label={nombre}
                title={nombre}
                onClick={() => {
                  setColor(hex);
                  if (herramienta === 'borrador') setHerramienta('lapiz');
                }}
                className={`size-8 shrink-0 rounded-full border-2 border-[#ffffff] shadow transition active:scale-90 ${color === hex ? 'ring-4 ring-[#7c3aed]' : 'ring-1 ring-[#94a3b8]'}`}
                style={{ background: hex }}
              />
            ))}
            <label
              title="Más colores"
              className={`relative size-8 shrink-0 cursor-pointer rounded-full border-2 border-[#ffffff] shadow transition active:scale-90 ${COLORES.some(([h]) => h === color) ? 'ring-1 ring-[#94a3b8]' : 'ring-4 ring-[#7c3aed]'}`}
              style={{ background: COLORES.some(([h]) => h === color) ? ARCOIRIS : `radial-gradient(${color} 45%, transparent 47%), ${ARCOIRIS}` }}
            >
              <span className="sr-only">Más colores</span>
              <input
                type="color"
                value={color}
                onChange={(e) => {
                  setColor(e.target.value);
                  if (herramienta === 'borrador') setHerramienta('lapiz');
                }}
                className="absolute inset-0 size-full cursor-pointer opacity-0"
              />
            </label>
          </div>
        </div>

        {ctx.resuelta ? (
          <div className="flex flex-col gap-2">
            <Boton variante="secundario" onClick={guardarPng} className="w-full">
              <Download className="size-5" aria-hidden="true" /> Guardar dibujo
            </Boton>
            <AvanceAuto ref={ctx.botonSeguir} ultima={ctx.ultima} ms={6500} onAvanzar={ctx.siguiente} />
          </div>
        ) : (
          <Comprobar onClick={listo} deshabilitado={libre ? !hayAlgo : !hayLapiz} texto={libre ? '✓ Terminé' : '✓ Listo'} />
        )}
      </div>
      <style>{ESTILOS}</style>
    </div>
  );
}

const ESTILOS = `
/* Tema infantil (rosa): hoja blanca con marco de color, consigna en cinta fuerte y herramientas que se hunden al tocarlas. */
.mj.mj-dibujo { background: linear-gradient(160deg, #fce7f3 0%, #fdf4ff 55%, #fef9c3 100%); border: 2px solid #fbcfe8; }
:root.oscuro .mj.mj-dibujo { background: linear-gradient(160deg, #2a1726 0%, #221a2e 60%, #2a2418 100%); border-color: #831843; }
.vista-completa .ajuste-caja > .modo-juego > .tarjeta.mj-dibujo { background: linear-gradient(160deg, #fce7f3 0%, #fdf4ff 55%, #fef9c3 100%) !important; border: 2px solid #fbcfe8 !important; }
:root.oscuro .vista-completa .ajuste-caja > .modo-juego > .tarjeta.mj-dibujo { background: linear-gradient(160deg, #2a1726 0%, #221a2e 60%, #2a2418 100%) !important; border-color: #831843 !important; }
.mj-dibujo .mj-marcador .chip { background: #fff; color: #3730a3; border: 2px solid #c7d2fe; font-weight: 900; }
.mj.mj-dibujo .mj-pregunta { background: #be185d; color: #fff; border-radius: 1.25rem; box-shadow: 0 8px 18px -6px #9d174d; }
.mj-dibujo .mj-pregunta span { color: #fce7f3; }
.mj-dibujo .mj-pregunta button { background: #fff; color: #db2777; }
.mj-dibujo .df-hoja { border: 2px solid #f472b6 !important; box-shadow: 0 11px 24px -9px #db2777; }
:root.oscuro .mj-dibujo .df-hoja { border-color: #be185d !important; box-shadow: 0 11px 24px -9px #831843; }
.mj.mj-dibujo .mj-panel { background: #fff; border: 2px solid #a78bfa; border-radius: 1.5rem; box-shadow: 0 9px 20px -7px #7c3aed; padding: .6rem; }
:root.oscuro .mj.mj-dibujo .mj-panel { background: #23262b; border-color: #5b21b6; box-shadow: 0 9px 20px -7px #4c1d95; }
.mj-dibujo .df-barra { border: 0; background: transparent; padding: 0; }
.mj-dibujo .df-herr { --k: #ec4899; border: 2px solid var(--k); background: color-mix(in srgb, var(--k) 14%, var(--mj-tarjeta)); color: color-mix(in srgb, var(--k) 70%, var(--mj-tinta)); box-shadow: 0 7px 16px -5px color-mix(in srgb, var(--k) 75%, transparent); }
.mj-dibujo .df-herr:nth-child(2) { --k: #f97316; } .mj-dibujo .df-herr:nth-child(3) { --k: #0ea5e9; }
.mj-dibujo .df-herr:nth-child(4) { --k: #8b5cf6; } .mj-dibujo .df-herr:nth-child(5) { --k: #ef4444; }
.mj-dibujo .df-herr.df-activa { background: var(--k); color: #fff; }
.mj-dibujo .df-herr:not(:disabled):active { transform: translateY(3px); box-shadow: none; }
.mj-dibujo .df-grosor { border: 2px solid #c4b5fd; box-shadow: 0 7px 16px -5px #a78bfa; }
.mj-dibujo .df-grosor:active { transform: translateY(3px); box-shadow: none; }
.mj-dibujo .mj-estado:not(.mj-rojo) { color: #be185d; }
:root.oscuro .mj-dibujo .mj-estado:not(.mj-rojo) { color: #f9a8d4; }
@media (max-width: 640px) {
  .mj.mj-dibujo { padding: .5rem; border-width: 2px; }
  .mj.mj-dibujo .mj-panel { padding: .45rem; }
  .mj-dibujo .df-hoja { border-width: 2px !important; }
}
/* Panel angosto (celular en horizontal): los grosores bajan a su propia fila. */
@media (orientation: landscape) and (max-height: 520px) { .df-herramientas { flex-wrap: wrap; } .df-herramientas > .df-grosores { flex-basis: 100%; } .df-herramientas > span[aria-hidden] { display: none; } }
.df-traza { stroke-dasharray: 1; stroke-dashoffset: 1; animation: df-traza .9s ease-out forwards, df-suave 1.2s 2.4s ease forwards; }
@keyframes df-traza { to { stroke-dashoffset: 0; } }
@keyframes df-suave { to { opacity: .45; } }
.df-pulso { transform-box: fill-box; transform-origin: center; animation: df-pulso 1.1s ease-in-out infinite; }
@keyframes df-pulso { 50% { transform: scale(1.35); } }
@media (prefers-reduced-motion: reduce) { .df-traza { animation: none; stroke-dashoffset: 0; } .df-pulso { animation: none; } }
`;

export default function DibujaFigura({ actividad, onComplete }) {
  // «Dibujo libre» siempre está a mano: desde la portada se abre una hoja para dibujar y colorear lo que quiera.
  const [soloLibre, setSoloLibre] = useState(false);
  const base = configDibujo(actividad);
  const cfg = soloLibre ? { ...base, modo: 'libre', consignas: [CONSIGNA_LIBRE] } : base;
  const libre = cfg.modo === 'libre';
  const juego = {
    icono: libre ? Palette : Shapes,
    color: '#db2777',
    clase: 'mj-dibujo',
    titulo: actividad.titulo || (libre ? 'Dibujo libre' : 'Dibuja la figura'),
    instruccion: actividad.instruccion || (libre ? 'Dibuja y colorea lo que te piden.' : 'Dibuja las figuras con el dedo o el mouse, y coloréalas.'),
    reglas: libre
      ? [`${cfg.consignas.length} ${cfg.consignas.length === 1 ? 'dibujo' : 'dibujos'}`, 'Colorea a tu gusto', 'Guarda tu dibujo']
      : [`${cfg.rondas} rondas`, `${INTENTOS_RONDA} intentos por ronda`, MODOS[cfg.modo]],
    generar: () => generarRondas(cfg),
    Ronda,
    evaluar: (ronda, trazos) => evaluarDibujo(ronda, trazos).ok,
    pista: pistaDibujo,
    explicacion: explicacionDibujo,
    pregunta: (r) => r.pregunta,
    detalle: { modo: cfg.modo },
    empezar: soloLibre,
    sinIntentos: libre,
    extraInicio:
      base.modo !== 'libre' && !enModoEvaluacion() ? (
        <Boton variante="secundario" tamano="lg" className="mt-3 w-full max-w-xs" onClick={() => setSoloLibre(true)}>
          <Palette className="size-5" aria-hidden="true" /> Dibujo libre
        </Boton>
      ) : null,
  };
  if (soloLibre) {
    juego.titulo = 'Dibujo libre';
    juego.reglas = ['Colorea a tu gusto', 'Guarda tu dibujo'];
  }
  return <MarcoRondas key={soloLibre ? 'libre' : 'figuras'} juego={juego} onComplete={onComplete} />;
}
