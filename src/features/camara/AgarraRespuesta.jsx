import { useEffect, useMemo, useRef, useState } from 'react';
import { ArrowDownToLine, Check, Grab } from 'lucide-react';
import { sonar, vibrar } from '../../ui/sonido.js';
import { FinJuego } from '../games/comun.jsx';
import { CSS_ESTANDAR, CintaPregunta, FilaEstandar } from '../games/Estandar.jsx';
import ModoCamara, { BotonCambiarModo, Escenario } from './Escenario.jsx';
import { aciertosNetos } from '../../dominio/camara/puntuacion.js';
import { animoPorSeguidas, seguidasTras } from '../../dominio/comun/animo.js';
import { armarPartida, CAJAS, cajaAmpliada, enCaja, posicionesTarjetas, tarjetaMasCercana, VIDAS_AGARRA } from '../../dominio/juegos/agarraLogica.js';

// Agarra la respuesta (tipo «camara-agarra»)
// Con cámara: junta pulgar e índice sobre la tarjeta con la respuesta correcta, llévala a la caja y abre los dedos para soltarla.
// Sin cámara: mantén presionada la tarjeta, arrástrala a la caja y suéltala (mouse o dedo).
//
// { tipo: "camara-agarra", titulo, instruccion?, rondas: [{ pregunta, opciones: [2-4], correcta, explicacion? }] }
//
// Vidas: 3. Soltar una respuesta equivocada en la caja quita una vida y la tarjeta vuelve a su sitio (soltarla
// fuera de la caja no cuenta). aciertos = preguntas bien − intentos equivocados; total = número de preguntas.
// Pantalla completa: marcador, pregunta, caja y tarjetas van dentro de la escena, que llena el espacio libre.
// Ayudas para apuntar: la tarjeta más cercana crece un poco (imán) y la caja se resalta cuando una tarjeta está cerca.

const COLOR = '#c2410c'; // naranja vivo (-700): la cinta de la pregunta y el borde de la caja
const MQ_VERTICAL = '(max-width: 640px) and (orientation: portrait)';
const MQ_BAJA = '(orientation: landscape) and (max-height: 440px)'; // celular acostado: escena baja
const PAUSA_MS = 1000;
const PAUSA_EXPLICA_MS = 1900;
const PAUSA_FIN_MS = 1100;

const ESTILOS = `${CSS_ESTANDAR}
.modo-juego > .tarjeta.ki-agarra, .vista-completa .ajuste-caja > .modo-juego > .tarjeta.ki-agarra { padding: .25rem !important; background: transparent !important; border: 0 !important; box-shadow: none !important; display: flex !important; flex-direction: column; }
@media (min-width: 640px) and (orientation: landscape) { .modo-juego .tarjeta.ki-agarra > .esc-camara > .esc-area > .escenario.esc-ancha { width: 100cqw; height: 100cqh; } }
.ki-agarra .escenario { --preg: clamp(3.4rem, 16cqh, 7rem); border-radius: 1rem; }
.ki-agarra .ag-fondo { background: #ffedd5; }
.ki-agarra .ag-fondo.ag-cam { background: rgb(255 237 213 / .18); }
.ki-agarra .ag-hud { position: absolute; z-index: 20; top: .5rem; left: 2%; right: 2%; }
.ki-agarra .ab-modo { position: relative; flex: 1 1 0; min-width: 3rem; height: 3rem; }
.ki-agarra .ab-modo > button { position: absolute; right: 0; top: 50%; translate: 0 -50%; white-space: nowrap; }
.ki-agarra .ag-aviso { position: absolute; z-index: 25; top: calc(3.8rem + var(--preg) + .3rem); left: 50%; translate: -50% 0; width: max-content; max-width: min(92%, 34rem); min-height: 2.5rem; display: flex; align-items: center; justify-content: center; border-radius: 1rem; padding: .2rem .9rem; text-align: center; font-size: .95rem; font-weight: 800; line-height: 1.15; color: #ffffff; pointer-events: none; }
.ki-agarra .ag-aviso.ag-temp { animation: ag-aviso 3s ease both; }
.ki-agarra .ag-preg { position: absolute; z-index: 10; left: 2%; right: 2%; top: 3.8rem; height: var(--preg); display: flex; }
.ki-agarra .ag-preg .std-pregunta { width: 100%; }
.ki-agarra .ag-preg .std-pregunta h2 { font-size: clamp(1rem, calc(var(--fs) * var(--u)), 2.8rem); }
.ki-agarra .ag-caja { display: flex; flex-direction: column; align-items: center; justify-content: center; width: 100%; height: 100%; border-radius: 1.1rem; border: .2rem solid var(--std-color); background: #fff7ed; color: var(--std-color); transition: background-color .15s, border-color .15s, color .15s; }
.ki-agarra .ag-caja.ag-cerca { background: #fed7aa; border-width: .3rem; }
.ki-agarra .ag-caja.ag-bien { border-color: #15803d; background: #dcfce7; color: #15803d; }
.ki-agarra .ag-caja.ag-mal { border-color: #b91c1c; background: #fee2e2; color: #b91c1c; animation: ag-sacude .45s ease-in-out; }
.ki-agarra .ag-caja svg { width: clamp(1.6rem, calc(7*var(--u)), 3.4rem); height: auto; aspect-ratio: 1; }
.ki-agarra .ag-pos { position: absolute; width: max-content; transform: translate(-50%, -50%); pointer-events: none; z-index: 10; transition: left .28s ease-out, top .28s ease-out; }
.ki-agarra .ag-v .ag-pos { width: 86%; }
.ki-agarra .ag-v .ag-tarjeta { justify-content: center; font-size: clamp(1.05rem, calc(5*var(--u)), 2rem); min-height: clamp(3.4rem, calc(11*var(--u)), 4.8rem); }
.ki-agarra .ag-pos.ag-mano { z-index: 20; transition: none; }
.ki-agarra .ag-tarjeta { display: flex; align-items: center; gap: calc(1.2*var(--u)); min-height: clamp(3.2rem, calc(10*var(--u)), 5.5rem); border-radius: calc(2.4*var(--u)); background: var(--c, #1d4ed8); border: .18rem solid transparent; padding: calc(1*var(--u)) calc(3*var(--u)); color: #ffffff; font-size: clamp(1.05rem, calc(4.2*var(--u)), 2rem); font-weight: 900; line-height: 1.1; transition: transform .12s; }
.ki-agarra .ag-pos[data-k="1"] .ag-tarjeta { --c: #6d28d9; }
.ki-agarra .ag-pos[data-k="2"] .ag-tarjeta { --c: #0f766e; }
.ki-agarra .ag-pos[data-k="3"] .ag-tarjeta { --c: #be185d; }
.ki-agarra .ag-pos.ag-iman .ag-tarjeta { transform: scale(1.08); border-color: #fde047; }
.ki-agarra .ag-pos.ag-mano .ag-tarjeta { transform: scale(1.06); border-color: #fde047; }
.ki-agarra .ag-tarjeta.ag-rebota { animation: ag-sacude .45s ease-in-out; }
.ki-agarra .ag-pinza { position: absolute; z-index: 25; top: 0; left: 0; width: 0; height: 0; pointer-events: none; opacity: 0; will-change: transform; }
.ki-agarra .ag-punta { position: absolute; top: -.65rem; width: .5rem; height: 1.3rem; border-radius: .3rem; background: #ffffff; border: .12rem solid #1e1b4b; transition: transform .12s ease-out; }
.ki-agarra .ag-punta.ag-pulgar { left: -.25rem; transform: translateX(-.95rem) rotate(-14deg); }
.ki-agarra .ag-punta.ag-indice { left: -.25rem; transform: translateX(.95rem) rotate(14deg); }
.ki-agarra .ag-pinza[data-cerrada="1"] .ag-pulgar { transform: translateX(-.22rem) rotate(0); }
.ki-agarra .ag-pinza[data-cerrada="1"] .ag-indice { transform: translateX(.22rem) rotate(0); }
@container (max-height: 360px) {
  .ki-agarra .escenario { --preg: 3.4rem; }
  .ki-agarra .ag-hud { top: .3rem; right: auto; left: 1%; }
  .ki-agarra .ag-hud .std-prog { width: 5.5rem; }
  .ki-agarra .ag-preg { top: .3rem; left: 15.8rem; right: 1%; }
  .ki-agarra .ag-aviso { top: 4rem; left: 1%; translate: none; width: 25%; min-height: 0; padding: .3rem .6rem; font-size: .875rem; }
  .ki-agarra .ag-aviso .line-clamp-2 { -webkit-line-clamp: 4; line-clamp: 4; }
}
@keyframes ag-sacude { 0%, 100% { translate: 0 0; } 20% { translate: -6px 0; } 45% { translate: 5px 0; } 70% { translate: -3px 0; } }
@keyframes ag-aviso { 0% { opacity: 0; } 8% { opacity: 1; } 82% { opacity: 1; } 100% { opacity: 0; } }
/* Animaciones propias: la pinza se cierra con un apretón, la respuesta agarrada se levanta con sombra y la caja se abre al acercarla; al soltarla bien, destello y palomita que rebota. */
.ki-agarra .ag-caja { position: relative; }
.ki-agarra .ag-caja.ag-cerca { animation: ag-llama .7s ease-in-out infinite; }
.ki-agarra .ag-caja.ag-cerca svg { animation: ag-baja .7s ease-in-out infinite; }
.ki-agarra .ag-caja.ag-bien { animation: ag-traga .55s cubic-bezier(.2, 1.6, .4, 1); }
.ki-agarra .ag-caja.ag-bien::after { content: ''; position: absolute; inset: 0; border-radius: inherit; pointer-events: none; background: radial-gradient(circle, rgb(255 255 255 / .9), rgb(74 222 128 / .45) 45%, rgb(74 222 128 / 0) 70%); animation: ag-destello .7s ease-out forwards; }
.ki-agarra .ag-caja.ag-bien svg { animation: ag-check .5s cubic-bezier(.2, 1.8, .4, 1); }
.ki-agarra .ag-pos:not(.ag-mano, .ag-iman) .ag-tarjeta:not(.ag-rebota) { animation: ag-flota 3.2s ease-in-out infinite; }
.ki-agarra .ag-pos:nth-child(odd):not(.ag-mano, .ag-iman) .ag-tarjeta:not(.ag-rebota) { animation-delay: -1.4s; }
.ki-agarra .ag-pos.ag-mano .ag-tarjeta { transform: scale(1.08) rotate(-2.5deg); box-shadow: 0 14px 22px -10px rgb(15 23 42 / .6); transition: transform .18s cubic-bezier(.2, 1.6, .4, 1), box-shadow .18s; }
.ki-agarra .ag-punta { transition: transform .16s cubic-bezier(.3, 1.8, .5, 1); box-shadow: 0 2px 6px rgb(15 23 42 / .35); }
.ki-agarra .ag-pinza[data-cerrada="1"]::after { content: ''; position: absolute; left: -1rem; top: -1rem; width: 2rem; height: 2rem; border-radius: 50%; border: 2px solid #fde047; animation: ag-aprieta .35s ease-out forwards; }
@keyframes ag-llama { 0%, 100% { transform: scale(1); } 50% { transform: scale(1.035); } }
@keyframes ag-baja { 0%, 100% { transform: translateY(-2px); } 50% { transform: translateY(4px); } }
@keyframes ag-traga { 0% { transform: scale(1); } 40% { transform: scale(1.1); } 100% { transform: scale(1); } }
@keyframes ag-destello { 0% { opacity: 0; transform: scale(.4); } 30% { opacity: 1; } 100% { opacity: 0; transform: scale(1.6); } }
@keyframes ag-check { 0% { transform: scale(0) rotate(-90deg); } 100% { transform: scale(1) rotate(0); } }
@keyframes ag-flota { 0%, 100% { transform: translateY(0); } 50% { transform: translateY(-3px); } }
@keyframes ag-aprieta { 0% { transform: scale(.4); opacity: .9; } 100% { transform: scale(1.5); opacity: 0; } }
@media (prefers-reduced-motion: reduce) { .ki-agarra :is(.ag-caja, .ag-caja svg, .ag-caja::after, .ag-pinza::after, .ag-pos .ag-tarjeta) { animation: none !important; } }
@media (prefers-reduced-motion: reduce) { .ki-agarra :is(.ag-tarjeta, .ag-caja, .ag-aviso, .ag-pos, .ag-punta) { animation: none !important; transition: none !important; } }
`;

function Juego({ actividad, camara, pasarATocar, volver, onComplete, onRepetir }) {
  const partida = useMemo(() => armarPartida(actividad), [actividad]);
  const n = partida.length;
  // Se decide al empezar: girar el teléfono a mitad de partida no cambia el diseño.
  const [modo] = useState(() => {
    if (typeof matchMedia !== 'function') return 'ancho';
    if (matchMedia(MQ_VERTICAL).matches) return 'vertical';
    return matchMedia(MQ_BAJA).matches ? 'fila' : 'ancho';
  });
  const vertical = modo === 'vertical';
  const caja = CAJAS[modo];
  const [fase, setFase] = useState('juego'); // juego | fin
  const [idx, setIdx] = useState(0);
  const [cerca, setCerca] = useState(false); // una tarjeta agarrada está sobre la caja (o muy cerca)
  const [vidas, setVidas] = useState(VIDAS_AGARRA);
  const [errores, setErrores] = useState(0);
  const [bien, setBien] = useState(0);
  const [aviso, setAviso] = useState(null);
  const [efecto, setEfecto] = useState(null); // { id, ok }
  const [rebota, setRebota] = useState(null);
  const cursorRef = useRef(null);
  const camEstado = useRef('inactivo');
  const nodos = useRef({});
  const fondoRef = useRef(null);
  const pinzaRef = useRef(null);
  const reposo = (k) => posicionesTarjetas(partida[k]?.opciones.length || 2, modo);
  const st = useRef({ idx: 0, agarrado: null, iman: -1, pinchAntes: false, pos: reposo(0), sobre: false, vidas: VIDAS_AGARRA, bien: 0, seguidas: 0, fin: false, pausa: false, nAviso: 0, W: 0, H: 0, cerrada: '', visible: '' });

  const ronda = partida[idx];

  useEffect(() => {
    if (fase !== 'juego') return undefined;
    let id;
    const timers = [];
    const cajaGrande = cajaAmpliada(caja);
    const avisar = (a) => setAviso({ ...a, n: (st.current.nAviso += 1) });
    const medir = () => {
      st.current.W = fondoRef.current?.clientWidth || 0;
      st.current.H = fondoRef.current?.clientHeight || 0;
    };
    medir();
    const ro = typeof ResizeObserver !== 'undefined' && fondoRef.current ? new ResizeObserver(medir) : null;
    ro?.observe(fondoRef.current);
    // La tarjeta se mueve directo en el nodo (sin React); al soltarla vuelve con la transición CSS.
    const llevarA = (k, p) => {
      const s = st.current;
      s.pos = s.pos.map((q, i) => (i === k ? p : q));
      const nodo = nodos.current[k];
      if (nodo) {
        nodo.style.left = `${p.x * 100}%`;
        nodo.style.top = `${p.y * 100}%`;
      }
    };
    const marcarIman = (k) => {
      const s = st.current;
      if (s.iman === k) return;
      nodos.current[s.iman]?.classList.remove('ag-iman');
      nodos.current[k]?.classList.add('ag-iman');
      s.iman = k;
    };
    const bucle = (t) => {
      id = requestAnimationFrame(bucle);
      if (document.hidden) return;
      const c = cursorRef.current?.current;
      const s = st.current;
      if (!c || s.fin) return;
      const cx = c.sx ?? c.x;
      const cy = c.sy ?? c.y;
      const pinza = c.visible && c.pinch;
      // cursor de pinza: dos puntas que se juntan al cerrar los dedos
      const el = pinzaRef.current;
      if (el) {
        const vis = c.visible ? '1' : '0';
        if (vis !== s.visible) el.style.opacity = s.visible = vis;
        if (c.visible) el.style.transform = `translate3d(${cx * s.W}px, ${cy * s.H}px, 0)`;
        const cer = c.pinch ? '1' : '0';
        if (cer !== s.cerrada) el.dataset.cerrada = s.cerrada = cer;
      }
      if (s.pausa) return;
      const relacion = s.W && s.H ? s.W / s.H : 4 / 3;
      // imán: la tarjeta más cercana al cursor crece un poco antes de agarrarla
      marcarIman(s.agarrado == null && c.visible && !pinza ? tarjetaMasCercana(s.pos, cx, cy, undefined, relacion) : -1);
      if (pinza && !s.pinchAntes && s.agarrado == null) {
        const k = tarjetaMasCercana(s.pos, cx, cy, undefined, relacion);
        if (k >= 0) {
          s.agarrado = k;
          marcarIman(-1);
          nodos.current[k]?.classList.add('ag-mano');
          sonar('click');
          vibrar(40);
        }
      }
      if (s.agarrado != null && pinza) {
        s.pos[s.agarrado] = { x: cx, y: cy };
        const nodo = nodos.current[s.agarrado];
        if (nodo) {
          nodo.style.left = `${cx * 100}%`;
          nodo.style.top = `${cy * 100}%`;
        }
        const dentro = enCaja(cx, cy, cajaGrande);
        if (dentro !== s.sobre) {
          s.sobre = dentro;
          setCerca(dentro);
        }
      }
      if (s.agarrado != null && !pinza) {
        const k = s.agarrado;
        const r = partida[s.idx];
        nodos.current[k]?.classList.remove('ag-mano'); // antes de moverla: así vuelve con la transición
        if (enCaja(cx, cy, cajaGrande)) {
          if (k === r.correcta) {
            s.bien += 1;
            s.seguidas = seguidasTras(s.seguidas, true);
            sonar('correcto');
            vibrar([90, 60, 160]);
            setBien(s.bien);
            setEfecto({ id: t, ok: true });
            llevarA(k, { x: caja.x, y: caja.y });
            avisar({ tipo: 'ok', texto: `${animoPorSeguidas(s.seguidas) || '¡Correcto!'}${r.explicacion ? ` ${r.explicacion}` : ''}` });
            s.pausa = true;
            if (s.idx + 1 >= partida.length) {
              s.fin = true;
              timers.push(setTimeout(() => setFase('fin'), PAUSA_FIN_MS));
            } else {
              timers.push(
                setTimeout(() => {
                  s.idx += 1;
                  s.pos = reposo(s.idx);
                  s.iman = -1;
                  s.pausa = false;
                  setIdx(s.idx);
                  setEfecto(null);
                  setAviso(null);
                }, r.explicacion ? PAUSA_EXPLICA_MS : PAUSA_MS),
              );
            }
          } else {
            s.vidas -= 1;
            s.seguidas = seguidasTras(s.seguidas, false);
            const v = s.vidas;
            sonar('incorrecto');
            vibrar([100, 50, 100]);
            setErrores((x) => x + 1);
            setVidas(v);
            setEfecto({ id: t, ok: false });
            setRebota({ id: k, n: t });
            avisar({ tipo: 'mal', texto: 'Esa no es.' });
            llevarA(k, reposo(s.idx)[k]);
            if (v <= 0) {
              s.fin = true;
              timers.push(setTimeout(() => setFase('fin'), 1200));
            }
          }
        } else {
          llevarA(k, reposo(s.idx)[k]);
        }
        s.agarrado = null;
        s.sobre = false;
        setCerca(false);
      }
      s.pinchAntes = pinza;
    };
    id = requestAnimationFrame(bucle);
    return () => {
      cancelAnimationFrame(id);
      ro?.disconnect();
      timers.forEach(clearTimeout);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [fase]);

  if (!n) return <p className="tarjeta text-center font-bold">Esta actividad no tiene preguntas completas configuradas.</p>;

  if (fase === 'fin') {
    const aciertos = aciertosNetos(bien, errores);
    return (
      <FinJuego
        aciertos={aciertos}
        total={n}
        mensaje={vidas <= 0 ? '¡Se acabaron las vidas!' : errores === 0 ? '¡Todas bien y sin errores!' : `¡Terminaste! ${errores === 1 ? '1 intento equivocado' : `${errores} intentos equivocados`}.`}
        onRepetir={onRepetir}
        onContinuar={() => onComplete({ aciertos, total: n, detalle: { errores, correctas: bien, vidas, modo: camara ? 'camara' : 'toque' } })}
      />
    );
  }

  const fx = efecto;
  const pos = st.current.pos;
  const claseAviso = aviso?.tipo === 'ok' ? 'bg-[#047857]' : 'bg-[#be123c]';
  const largoP = ronda.pregunta.length;
  const letraP = vertical ? (largoP > 60 ? 4.4 : largoP > 30 ? 5.2 : 6) : largoP > 60 ? 2.8 : largoP > 30 ? 3.6 : 4.6;

  return (
    <div className="tarjeta ki-agarra overflow-hidden" style={{ '--std-color': COLOR }}>
      <style>{ESTILOS}</style>
      <Escenario
        camara={camara}
        onSinCamara={pasarATocar}
        onEstado={(e) => (camEstado.current = e)}
        claseEscena={vertical ? 'escenario esc-llena [--ratio:.75]' : 'escenario esc-ancha [--ratio:1.333]'}
      >
        {(c) => {
          cursorRef.current = c;
          return (
            <div ref={fondoRef} className={`ag-fondo ${camara ? 'ag-cam' : ''} absolute inset-0 ${vertical ? 'ag-v' : ''}`}>
              {/* una sola fila (estándar): avance en segmentos · «Cambiar modo» · corazones */}
              <div className="ag-hud" onPointerDown={(e) => e.stopPropagation()}>
                <FilaEstandar hechas={Math.min(idx, n)} total={n} vidas={vidas} maxVidas={VIDAS_AGARRA} sobreVideo={camara}>
                  <span className="ab-modo"><BotonCambiarModo onConfirmar={volver} compacto /></span>
                </FilaEstandar>
              </div>

              {aviso && (
                <p key={aviso.n} role="status" aria-live="assertive" className={`ag-aviso ag-temp ${claseAviso}`}><span className="line-clamp-2">{aviso.texto}</span></p>
              )}

              <div key={`p${idx}`} className="ag-preg" style={{ '--fs': letraP }} onPointerDown={(e) => e.stopPropagation()}>
                <CintaPregunta texto={ronda.pregunta} etiqueta="Escuchar la pregunta" />
              </div>

              <div
                className="pointer-events-none absolute"
                style={{ left: `${(caja.x - caja.ancho / 2) * 100}%`, top: `${(caja.y - caja.alto / 2) * 100}%`, width: `${caja.ancho * 100}%`, height: `${caja.alto * 100}%` }}
              >
                <div key={`caja-${fx?.id ?? 0}`} className={`ag-caja ${fx ? (fx.ok ? 'ag-bien' : 'ag-mal') : ''} ${cerca && !fx ? 'ag-cerca' : ''}`} aria-hidden="true">
                  {fx?.ok ? <Check strokeWidth={3} /> : <ArrowDownToLine strokeWidth={2.4} />}
                </div>
              </div>

              {ronda.opciones.map((texto, k) => {
                const p = pos[k] || reposo(idx)[k];
                return (
                  <div
                    key={`${idx}-${k}`}
                    ref={(nd) => {
                      if (nd) nodos.current[k] = nd;
                      else delete nodos.current[k];
                    }}
                    className="ag-pos"
                    data-k={k}
                    style={{ left: `${p.x * 100}%`, top: `${p.y * 100}%`, maxWidth: vertical ? '92%' : `${ronda.opciones.length > 3 ? 44 : 92 / ronda.opciones.length}%` }}
                  >
                    <div
                      key={rebota?.id === k ? rebota.n : 'q'}
                      className={`ag-tarjeta ${rebota?.id === k ? 'ag-rebota' : ''}`}
                    >
                      <span className="min-w-0 break-words">{texto}</span>
                    </div>
                  </div>
                );
              })}

              {/* cursor de pinza: pulgar e índice se acercan al juntarse */}
              <div ref={pinzaRef} className="ag-pinza" aria-hidden="true">
                <span className="ag-punta ag-pulgar" />
                <span className="ag-punta ag-indice" />
              </div>
            </div>
          );
        }}
      </Escenario>
    </div>
  );
}

export default function AgarraRespuesta({ actividad, onComplete }) {
  const [partida, setPartida] = useState(0);
  return (
    <ModoCamara
      actividad={actividad}
      etiqueta="Agarra la respuesta"
      instruccion={actividad.instruccion || 'Agarra la respuesta correcta y suéltala en la caja.'}
      icono={Grab}
      color={COLOR}
      reglas={[`${VIDAS_AGARRA} vidas`, 'Cámara: junta pulgar e índice sobre la respuesta, llévala a la caja y abre los dedos', 'Sin cámara: arrastra la tarjeta a la caja']}
      sinTarjeta
    >
      {(p) => <Juego key={partida} actividad={actividad} onComplete={onComplete} onRepetir={() => setPartida((x) => x + 1)} {...p} />}
    </ModoCamara>
  );
}
