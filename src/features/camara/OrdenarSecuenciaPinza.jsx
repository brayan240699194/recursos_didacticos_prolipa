import { useEffect, useMemo, useRef, useState } from 'react';
import { Flame, Grab, ListOrdered } from 'lucide-react';
import { BotonEscuchar } from '../../ui/componentes/Comunes.jsx';
import Confetti from '../../ui/componentes/Confetti.jsx';
import { sonar, vibrar } from '../../ui/sonido.js';
import { Chispas, FinJuego, Marcador } from '../games/comun.jsx';
import { PALETAS, cssMarcoInfantil } from '../games/marcoInfantil.js';
import ModoCamara, { BotonCambiarModo, Escenario } from './Escenario.jsx';
import { aciertosNetos, puntosAcierto, rapidezDe } from '../../dominio/camara/puntuacion.js';
import { ALTO_RANURAS, VIDAS_SECUENCIA, configDe, evaluarColocacion, generarPartida, posCartaInicial, posRanura, ranuraBajo, tarjetaCercana, textoPista } from '../../dominio/juegos/secuenciaPinzaLogica.js';

// Ordena la secuencia con la pinza
// Junta pulgar e índice sobre una etapa (o mantenla presionada), llévala a su casillero numerado y suéltala.
//
// { tipo: "camara-secuencia", titulo, instruccion?, proceso?: "todos"|"agua"|"mariposa"|"planta"|"rana"|"dia"|"pan"|"reciclaje",
//   nombreProceso?, pasos?: ["Primera etapa", "Segunda etapa", …] (de 3 a 6, en orden) }
//
// Vidas: 3. Soltar una etapa en el casillero equivocado quita una vida (soltarla fuera o en un casillero ya
// ocupado solo la devuelve a su sitio). aciertos = etapas bien puestas − errores; total = número de etapas.

const SEG_REFERENCIA = 8;
const COLOR = '#16a34a';

// Estilo infantil (turquesa) y animaciones: solo CSS, no tocan la lógica. Las fichas que arrastra el bucle se mueven
// por su contenedor (left/top); aquí solo se anima la ficha de adentro.
const ESTILOS_TEMA = `${cssMarcoInfantil('ki-sec', PALETAS.turquesa)}
@keyframes ki-sec-pop { from { opacity: 0; transform: scale(.6) rotate(-6deg); } 70% { opacity: 1; transform: scale(1.06) rotate(1deg); } to { opacity: 1; transform: none; } }
@keyframes ki-sec-salto { 0% { transform: none; } 30% { transform: translateY(-10px) scale(1.1); } 60% { transform: translateY(0) scale(.96); } 100% { transform: none; } }
@keyframes ki-sec-baja { from { opacity: 0; transform: translateY(-10px) scale(.97); } to { opacity: 1; transform: none; } }
.ki-sec .ki-consigna { animation: ki-sec-baja .45s cubic-bezier(.34,1.56,.64,1) backwards; }
.ki-sec .sq-ficha { border-width: 2px; border-radius: 1rem; box-shadow: 0 9px 20px -7px #0f766e, 0 8px 14px #0f172a33; animation: ki-sec-pop .45s cubic-bezier(.34,1.56,.64,1) backwards; }
.ki-sec .sq-ficha:not(.ring-4) { border-color: #2dd4bf; }
.ki-sec .sq-ficha.sq-mal { animation: sq-mal .45s ease-in-out; }
.ki-sec .sq-bien { animation: ki-sec-salto .55s cubic-bezier(.34,1.56,.64,1); }
@media (prefers-reduced-motion: reduce) { .ki-sec .ki-consigna, .ki-sec .sq-ficha, .ki-sec .sq-ficha.sq-mal, .ki-sec .sq-bien { animation: none; } }
`;

function Juego({ actividad, camara, pasarATocar, volver, onComplete, onRepetir }) {
  const cfg = useMemo(() => configDe(actividad), [actividad]);
  const partida = useMemo(() => generarPartida(cfg), [cfg]);
  const { etapas, orden, nombre } = partida;
  const n = etapas.length;
  const inicial = useMemo(() => {
    const p = [];
    orden.forEach((rango, j) => { p[rango] = posCartaInicial(j, n); });
    return p;
  }, [orden, n]);

  const [fase, setFase] = useState('juego');
  const [pos, setPos] = useState(inicial);
  const [colocadas, setColocadas] = useState(() => new Set());
  const [agarrada, setAgarrada] = useState(null);
  const [sobre, setSobre] = useState(-1);
  const [vidas, setVidas] = useState(VIDAS_SECUENCIA);
  const [puntos, setPuntos] = useState(0);
  const [racha, setRacha] = useState(0);
  const [mejorRacha, setMejorRacha] = useState(0);
  const [errores, setErrores] = useState(0);
  const [aviso, setAviso] = useState(null);
  const [efecto, setEfecto] = useState(null); // { id, ranura, ok, texto }
  const [rebota, setRebota] = useState(null);
  const [confeti, setConfeti] = useState(0);
  const cursorRef = useRef(null);
  const camEstado = useRef('inactivo');
  const st = useRef({ agarrada: null, pinchAntes: false, colocadas: new Set(), pos: inicial, sobre: -1, vidas: VIDAS_SECUENCIA, racha: 0, tUltimo: null, fin: false });
  // Fluidez: la tarjeta que se arrastra se mueve directo en su nodo; React no redibuja en cada cuadro.
  const nodos = useRef({});

  useEffect(() => {
    if (fase !== 'juego') return undefined;
    let id;
    const volverASitio = (rango) => {
      const s = st.current;
      s.pos = s.pos.map((p, k) => (k === rango ? inicial[k] : p));
      setPos(s.pos);
    };
    const bucle = (t) => {
      id = requestAnimationFrame(bucle);
      const c = cursorRef.current?.current;
      const s = st.current;
      if (!c || s.fin) return;
      if (s.tUltimo == null || (camara && camEstado.current !== 'activo')) s.tUltimo = t;
      const cx = c.sx ?? c.x;
      const cy = c.sy ?? c.y;
      const pinza = c.visible && c.pinch;
      if (pinza && !s.pinchAntes && s.agarrada == null) {
        const mejor = tarjetaCercana(s.pos, s.colocadas, cx, cy);
        if (mejor >= 0) {
          s.agarrada = mejor;
          setAgarrada(mejor);
          sonar('click');
          vibrar(40);
        }
      }
      if (s.agarrada != null && pinza) {
        s.pos = s.pos.map((p, k) => (k === s.agarrada ? { x: cx, y: cy } : p));
        const nodo = nodos.current[s.agarrada];
        if (nodo) {
          nodo.style.left = `${cx * 100}%`;
          nodo.style.top = `${cy * 100}%`;
        }
        const b = ranuraBajo(cx, cy, n);
        if (b !== s.sobre) { s.sobre = b; setSobre(b); }
      }
      if (s.agarrada != null && !pinza) {
        const rango = s.agarrada;
        const ranura = ranuraBajo(cx, cy, n);
        const res = ranura < 0 ? 'fuera' : evaluarColocacion(rango, ranura, s.colocadas);
        if (res === 'bien') {
          s.racha += 1;
          const ganados = puntosAcierto({ base: 100, rapidez: rapidezDe((t - s.tUltimo) / 1000, SEG_REFERENCIA), racha: s.racha });
          s.tUltimo = t;
          sonar(s.racha >= 3 ? 'racha' : 'correcto');
          vibrar([90, 60, 160]);
          s.colocadas = new Set([...s.colocadas, ranura]);
          s.pos = s.pos.map((p, k) => (k === rango ? posRanura(ranura, n) : p));
          setPos(s.pos);
          setColocadas(s.colocadas);
          setPuntos((p) => p + ganados);
          setRacha(s.racha);
          setMejorRacha((m) => Math.max(m, s.racha));
          setEfecto({ id: t, ranura, ok: true, texto: '¡Bien!' });
          setAviso({ tipo: 'ok', texto: `¡Etapa ${ranura + 1}!${s.racha > 1 ? ` · racha ×${s.racha}` : ''}` });
          if (s.colocadas.size === n) {
            s.fin = true;
            setConfeti((x) => x + 1);
            setTimeout(() => setFase('fin'), 1000);
          } else if (s.racha % 3 === 0) setConfeti((x) => x + 1);
        } else if (res === 'mal') {
          s.racha = 0;
          s.vidas -= 1;
          sonar('incorrecto');
          vibrar([100, 50, 100]);
          setErrores((x) => x + 1);
          setVidas(s.vidas);
          setRacha(0);
          setEfecto({ id: t, ranura, ok: false });
          setRebota({ id: rango, n: t });
          setAviso({ tipo: 'mal', texto: s.vidas > 0 ? `Esa etapa no va ahí. ${textoPista(etapas, s.colocadas)} Te ${s.vidas === 1 ? 'queda 1 vida' : `quedan ${s.vidas} vidas`}.` : 'Esa etapa no va ahí. ¡Se acabaron las vidas!' });
          volverASitio(rango);
          if (s.vidas <= 0) {
            s.fin = true;
            setTimeout(() => setFase('fin'), 1200);
          }
        } else {
          volverASitio(rango);
        }
        s.agarrada = null;
        s.sobre = -1;
        setAgarrada(null);
        setSobre(-1);
      }
      s.pinchAntes = pinza;
    };
    id = requestAnimationFrame(bucle);
    return () => cancelAnimationFrame(id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [fase]);

  const colocadasN = colocadas.size;
  if (fase === 'fin') {
    const aciertos = aciertosNetos(colocadasN, errores);
    return (
      <FinJuego
        aciertos={aciertos}
        total={n}
        puntos={puntos}
        mensaje={vidas <= 0 ? '¡Se acabaron las vidas!' : errores === 0 ? '¡Todo en orden y sin errores!' : `¡Todo en orden! ${errores === 1 ? '1 intento equivocado' : `${errores} intentos equivocados`}.`}
        onRepetir={onRepetir}
        onContinuar={() => onComplete({ aciertos, total: n, detalle: { puntos, mejorRacha, errores, ordenadas: colocadasN, vidas, proceso: nombre, modo: camara ? 'camara' : 'toque' } })}
      />
    );
  }

  const instruccion = actividad.instruccion || `Ordena las etapas: ${nombre}.`;

  return (
    <div className="tarjeta overflow-hidden ki-sec">
      <Confetti key={confeti} activo={confeti > 0} />
      <Marcador puntos={puntos} vidas={vidas} combo={racha} progreso={`${colocadasN}/${n}`} />

      <div className="mb-3 flex flex-wrap items-center gap-2 text-xs font-bold">
        <span className="chip bg-green-100 text-green-800" aria-label={`${colocadasN} de ${n} etapas en su lugar`}>
          <ListOrdered className="size-4" aria-hidden="true" /> {colocadasN} de {n}
        </span>
        {racha > 1 && (
          <span key={racha} className="chip animate-pop bg-orange-100 text-orange-800">
            <Flame className="size-4" aria-hidden="true" /> ¡{racha} seguidas!
          </span>
        )}
        <span className="flex-1" />
        <BotonCambiarModo onConfirmar={volver} />
      </div>

      <div className="ki-consigna mb-3 flex items-center gap-2">
        <BotonEscuchar texto={instruccion} etiqueta="Escuchar instrucciones" />
        <h2 className="flex-1 text-lg leading-snug font-black sm:text-xl">{instruccion}</h2>
      </div>

      <Escenario camara={camara} onSinCamara={pasarATocar} onEstado={(e) => (camEstado.current = e)} claseEscena="escenario esc-ancha [--ratio:1.333] [--max:42rem] [--reservado:21rem]">
        {(c) => {
          cursorRef.current = c;
          return (
            <>
              {etapas.map((_, k) => {
                const p = posRanura(k, n);
                const dentro = colocadas.has(k) ? etapas[k] : null;
                const fx = efecto?.ranura === k ? efecto : null;
                const activa = sobre === k;
                return (
                  <div key={k} className="pointer-events-none absolute" style={{ left: `${(p.x - 0.45 / n) * 100}%`, top: '4%', width: `${(0.9 / n) * 100}%`, height: `${(ALTO_RANURAS - 0.08) * 100}%` }}>
                    {/* Clave distinta de la de Chispas: con la misma, React dejaba copias viejas de la ranura. */}
                    <div
                      key={`ranura-${fx?.id ?? 0}`}
                      className={`relative flex size-full flex-col items-center justify-center rounded-2xl border-4 border-dashed p-1 text-center font-black text-[#1e293b] transition-[background-color,transform] duration-150 ${fx ? (fx.ok ? 'sq-bien' : 'sq-mal') : ''} ${activa ? 'scale-105' : ''}`}
                      style={{
                        borderColor: fx && !fx.ok ? '#dc2626' : COLOR,
                        background: dentro ? 'rgba(220,252,231,.92)' : activa ? `color-mix(in srgb, ${COLOR} 28%, #ffffff)` : 'rgba(255,255,255,.78)',
                        boxShadow: activa ? `0 0 0 4px ${COLOR}55, 0 8px 18px ${COLOR}55` : 'none',
                      }}
                    >
                      <span className="absolute top-0.5 left-1 flex size-5 items-center justify-center rounded-full bg-[#16a34a] text-xs font-black text-[#ffffff] sm:size-6 sm:text-sm">{k + 1}</span>
                      {dentro ? (
                        <>
                          <span className="sq-cae text-[length:clamp(1.5rem,calc(5*var(--u)),3rem)] leading-none">{dentro[0]}</span>
                          <span className="text-[length:clamp(.7rem,calc(1.9*var(--u)),1.1rem)] leading-tight">{dentro[1]}</span>
                        </>
                      ) : (
                        <span className="text-[length:clamp(1.2rem,calc(4*var(--u)),2.2rem)] text-[#94a3b8]" aria-hidden="true">{k === 0 ? '▶' : '…'}</span>
                      )}
                    </div>
                    {fx?.ok && <Chispas key={`chispa-${fx.id}`} x="50%" y="55%" color={COLOR} texto={fx.texto} />}
                  </div>
                );
              })}
              {etapas.map((e, rango) => {
                if (colocadas.has(rango)) return null;
                const p = st.current.pos[rango] || pos[rango]; // la posición viva (también mientras se arrastra)
                const enMano = agarrada === rango;
                return (
                  <div
                    key={rango}
                    ref={(nodo) => {
                      if (nodo) nodos.current[rango] = nodo;
                      else delete nodos.current[rango];
                    }}
                    className={`pointer-events-none absolute w-max ${enMano ? 'z-20' : 'z-10'}`} style={{ left: `${p.x * 100}%`, top: `${p.y * 100}%`, transform: 'translate(-50%,-50%)', maxWidth: `${Math.min(40, 92 / (n <= 3 ? n : Math.ceil(n / 2)))}%` }}>
                    <div
                      key={rebota?.id === rango ? rebota.n : 'q'}
                      className={`sq-ficha flex min-h-[clamp(3rem,calc(8*var(--u)),5rem)] items-center gap-[calc(1*var(--u))] rounded-xl border-2 bg-[#ffffff] px-[calc(2*var(--u))] py-[calc(1*var(--u))] text-[length:clamp(.85rem,calc(2.8*var(--u)),1.6rem)] leading-tight font-extrabold text-[#1e293b] shadow-lg transition-transform ${enMano ? 'scale-110 rotate-[-3deg] border-emerald-500 shadow-2xl ring-4 ring-emerald-400' : 'border-[#cbd5e1]'} ${rebota?.id === rango ? 'sq-mal' : ''}`}
                    >
                      <span aria-hidden="true">{e[0]}</span>
                      <span>{e[1]}</span>
                      {!enMano && <Grab className="size-[1.1em] shrink-0 text-[#64748b]" aria-hidden="true" />}
                    </div>
                  </div>
                );
              })}
            </>
          );
        }}
      </Escenario>

      <p role="status" aria-live="assertive" className={`mt-3 min-h-7 text-center text-lg font-black ${aviso?.tipo === 'ok' ? 'text-emerald-600' : aviso?.tipo === 'mal' ? 'text-rose-600' : 'text-suave'}`}>
        {aviso?.texto || (camara ? 'Junta pulgar e índice sobre una etapa, llévala a su casillero y abre los dedos.' : 'Mantén presionada una etapa, arrástrala a su casillero y suéltala.')}
      </p>
      <p className="sr-only">Etapas por ordenar: {etapas.filter((_, i) => !colocadas.has(i)).map((e) => e[1]).join(', ') || 'ninguna'}.</p>

      <style>{ESTILOS_TEMA}</style>
      <style>{`
        @keyframes sq-bien { 0% { transform: scale(1) } 40% { transform: scale(1.08) } 100% { transform: scale(1) } }
        .sq-bien { animation: sq-bien .4s cubic-bezier(.34,1.56,.64,1) }
        @keyframes sq-mal { 0%,100% { transform: translateX(0) } 20% { transform: translateX(-6px) } 45% { transform: translateX(5px) } 70% { transform: translateX(-3px) } }
        .sq-mal { animation: sq-mal .45s ease-in-out }
        @keyframes sq-cae { from { transform: translateY(-14px) scale(.4); opacity: 0 } to { transform: none; opacity: 1 } }
        .sq-cae { display: inline-block; animation: sq-cae .35s ease-out both }
        @media (prefers-reduced-motion: reduce) { .sq-bien, .sq-mal, .sq-cae { animation: none } }
      `}</style>
    </div>
  );
}

export default function OrdenarSecuenciaPinza({ actividad, onComplete }) {
  const [partida, setPartida] = useState(0);
  return (
    <ModoCamara
      actividad={actividad}
      etiqueta="Ordena la secuencia con la pinza"
      instruccion={actividad.instruccion || 'Agarra cada etapa y suéltala en su casillero, en orden.'}
      icono={ListOrdered}
      color={COLOR}
      reglas={['3 vidas', 'Rapidez = más puntos', 'Racha = combo']}
      sinTarjeta
    >
      {(p) => <Juego key={partida} actividad={actividad} onComplete={onComplete} onRepetir={() => setPartida((n) => n + 1)} {...p} />}
    </ModoCamara>
  );
}
