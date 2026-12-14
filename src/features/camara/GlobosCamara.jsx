import { useEffect, useRef, useState } from 'react';
import { Flame, PartyPopper, Target } from 'lucide-react';
import { BotonEscuchar } from '../../ui/componentes/Comunes.jsx';
import Confetti from '../../ui/componentes/Confetti.jsx';
import { sonar, vibrar } from '../../ui/sonido.js';
import { Chispas, FinJuego, Marcador } from '../games/comun.jsx';
import { cssMarcoInfantil, PALETAS } from '../games/marcoInfantil.js';
import ModoCamara, { BotonCambiarModo, Escenario } from './Escenario.jsx';
import { aciertosNetos, puntosAcierto, rapidezDe } from '../../dominio/camara/puntuacion.js';
import { mezclar } from '../../dominio/comun/utilidades.js';

// Revienta los globos
// Los globos suben por el escenario con una palabra. Revienta solo los que cumplen la consigna:
// con cámara, apunta con el índice un instante (o junta pulgar e índice); sin cámara, tócalos.
//
// { tipo: "camara-globos", titulo, rondas: [{ consigna, correctos: [...], incorrectos: [...] }] }
//
// Vidas: 3. Cada globo equivocado quita una vida (antes solo restaba aciertos y se podía reventar
// todo al azar sin consecuencia). Con 0 vidas termina la partida.
// aciertos = globos correctos reventados − globos equivocados (si se completa todo, es lo mismo que
// antes: total de correctos − errores); total = número de globos correctos de todas las rondas.

// Colores oscuros para que el texto blanco tenga contraste ≥ 4.5:1
const COLORES = ['#dc2626', '#b45309', '#047857', '#2563eb', '#7e22ce', '#be185d'];
const RADIO = 0.13; // fracción del ancho del escenario
const DWELL_MS = 800; // apuntar un instante con el dedo = reventar
const SEG_REFERENCIA = 5; // reventar un correcto antes de esto da bonus por rapidez
const COLOR = '#e11d48';

const crearGlobos = (ronda) =>
  mezclar([...ronda.correctos.map((t) => ({ t, ok: true })), ...ronda.incorrectos.map((t) => ({ t, ok: false }))]).map((g, k, arr) => ({
    ...g,
    id: k,
    x: 0.12 + (0.76 * (k + 0.5)) / arr.length,
    y: 0.45 + (k % 2) * 0.3 + Math.random() * 0.12,
    v: 0.045 + Math.random() * 0.03,
    color: COLORES[k % COLORES.length],
    vivo: true,
  }));

function Juego({ actividad, camara, pasarATocar, volver, onComplete, onRepetir }) {
  const rondas = actividad.rondas || [];
  const [fase, setFase] = useState('juego'); // juego | fin
  const [r, setR] = useState(0);
  const [globos, setGlobos] = useState(() => (rondas[0] ? crearGlobos(rondas[0]) : []));
  const [vidas, setVidas] = useState(3);
  const [puntos, setPuntos] = useState(0);
  const [racha, setRacha] = useState(0);
  const [mejorRacha, setMejorRacha] = useState(0);
  const [errores, setErrores] = useState(0);
  const [buenos, setBuenos] = useState(0);
  const [aviso, setAviso] = useState(null); // { tipo: 'ok' | 'mal', texto }
  const [explosiones, setExplosiones] = useState([]);
  const [confeti, setConfeti] = useState(0);
  const [sacude, setSacude] = useState(0);
  const cursorRef = useRef(null);
  const camEstado = useRef('inactivo');
  // Fluidez: la posición de cada globo vive aquí y se escribe directo en su nodo (top) en cada cuadro.
  // React solo vuelve a dibujar cuando un globo revienta o cambia la ronda.
  const estado = useRef({ globos, dwell: {}, pausa: false, vidas: 3, racha: 0, tUltimo: null });
  const nodos = useRef({});

  const totalCorrectos = rondas.reduce((n, x) => n + x.correctos.length, 0);
  const quedan = globos.filter((g) => g.vivo && g.ok).length;

  const explotar = (g, texto) => {
    const id = `${Date.now()}-${g.id}`;
    setExplosiones((l) => [...l, { id, x: g.x, y: g.y, color: g.color, texto }]);
    setTimeout(() => setExplosiones((l) => l.filter((e) => e.id !== id)), 900);
  };

  useEffect(() => {
    if (fase !== 'juego' || !rondas[r]) return undefined;
    let id;
    let t0 = performance.now();
    const st = estado.current;
    st.tUltimo = null;
    const bucle = (t) => {
      id = requestAnimationFrame(bucle);
      const dt = Math.min(0.05, (t - t0) / 1000);
      t0 = t;
      const c = cursorRef.current?.current;
      if (st.pausa) return;
      // Mientras la cámara se prepara, el reloj de rapidez no corre
      if (st.tUltimo == null || (camara && camEstado.current !== 'activo')) st.tUltimo = t;
      const reventados = [];
      let mayor = 0;
      for (const g of st.globos) {
        if (!g.vivo) continue;
        g.y -= g.v * dt;
        if (g.y < -0.2) g.y = 1.15; // vuelve a subir
        const nodo = nodos.current[g.id];
        if (nodo) nodo.style.top = `${g.y * 100}%`;
        if (!c?.visible) continue;
        const dx = ((c.sx ?? c.x) - g.x) * 4;
        const dy = ((c.sy ?? c.y) - g.y) * 3; // 4:3 → mismas unidades
        if (Math.hypot(dx, dy) < RADIO * 4) {
          st.dwell[g.id] = st.dwell[g.id] || t;
          mayor = Math.max(mayor, Math.min(1, (t - st.dwell[g.id]) / DWELL_MS));
          if (c.pinch || t - st.dwell[g.id] > DWELL_MS) {
            g.vivo = false;
            reventados.push(g);
          }
        } else delete st.dwell[g.id];
      }
      if (c) c.dwell = c.pinch ? 0 : mayor;
      if (!reventados.length) return;
      const sig = [...st.globos];
      for (const g of reventados) {
        delete st.dwell[g.id];
        if (g.ok) {
          st.racha += 1;
          const ganados = puntosAcierto({ base: 50, rapidez: rapidezDe((t - st.tUltimo) / 1000, SEG_REFERENCIA), racha: st.racha });
          st.tUltimo = t;
          const rachaAhora = st.racha;
          sonar(rachaAhora >= 3 ? 'racha' : 'correcto');
          vibrar(90);
          setBuenos((b) => b + 1);
          setPuntos((p) => p + ganados);
          setRacha(rachaAhora);
          setMejorRacha((m) => Math.max(m, rachaAhora));
          setAviso({ tipo: 'ok', texto: rachaAhora > 1 ? `¡«${g.t}» sí! · racha ×${rachaAhora}` : `¡«${g.t}» sí!` });
          if (rachaAhora % 5 === 0) setConfeti((n) => n + 1);
          explotar(g, '¡Bien!');
        } else {
          st.racha = 0;
          st.vidas -= 1;
          const v = st.vidas;
          sonar('incorrecto');
          vibrar([100, 50, 100]);
          setErrores((e) => e + 1);
          setVidas(v);
          setRacha(0);
          setSacude((n) => n + 1);
          setAviso({ tipo: 'mal', texto: v > 0 ? `«${g.t}» no era. ¡Cuidado! Te ${v === 1 ? 'queda 1 vida' : `quedan ${v} vidas`}.` : `«${g.t}» no era. ¡Se acabaron las vidas!` });
          explotar(g, null);
        }
      }
      st.globos = sig;
      setGlobos(sig);
      if (st.vidas <= 0) {
        st.pausa = true;
        setTimeout(() => setFase('fin'), 1100);
        return;
      }
      if (!sig.some((g) => g.vivo && g.ok)) {
        st.pausa = true;
        const ultima = r + 1 >= rondas.length;
        setConfeti((n) => n + 1);
        setAviso({ tipo: 'ok', texto: ultima ? '¡Reventaste todos los globos correctos!' : `¡Ronda ${r + 1} completada! Prepárate…` });
        setTimeout(() => {
          if (!ultima) {
            const n = crearGlobos(rondas[r + 1]);
            st.globos = n;
            nodos.current = {};
            st.dwell = {};
            st.pausa = false;
            setR(r + 1);
            setGlobos(n);
            setAviso(null);
          } else setFase('fin');
        }, 1300);
      }
    };
    id = requestAnimationFrame(bucle);
    return () => cancelAnimationFrame(id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [r, fase]);

  if (!rondas.length) return <p className="tarjeta text-center font-bold">Esta actividad no tiene rondas configuradas.</p>;

  if (fase === 'fin') {
    const aciertos = aciertosNetos(buenos, errores);
    return (
      <FinJuego
        aciertos={aciertos}
        total={totalCorrectos}
        puntos={puntos}
        mensaje={
          vidas <= 0
            ? '¡Se acabaron las vidas!'
            : errores === 0
              ? '¡Todos los globos correctos y sin errores!'
              : `¡Todos los globos correctos! ${errores === 1 ? '1 globo equivocado' : `${errores} globos equivocados`}.`
        }
        onRepetir={onRepetir}
        onContinuar={() =>
          onComplete({
            aciertos,
            total: totalCorrectos,
            detalle: { puntos, mejorRacha, errores, reventados: buenos, vidas, rondas: vidas > 0 ? rondas.length : r, modo: camara ? 'camara' : 'toque' },
          })
        }
      />
    );
  }

  return (
    <div className="tarjeta ki-globos overflow-hidden">
      <Confetti key={confeti} activo={confeti > 0} />
      <Marcador puntos={puntos} vidas={vidas} combo={racha} progreso={`Ronda ${r + 1}/${rondas.length}`} />

      <div className="mb-3 flex flex-wrap items-center gap-2 text-xs font-bold">
        <span className="chip bg-rose-100 text-rose-800" aria-label={`Quedan ${quedan} globos correctos`}>
          <Target className="size-4" aria-hidden="true" /> Quedan {quedan}
        </span>
        {racha > 1 && (
          <span key={racha} className="chip animate-pop bg-orange-100 text-orange-800">
            <Flame className="size-4" aria-hidden="true" /> ¡{racha} seguidos!
          </span>
        )}
        <span className="flex-1" />
        <BotonCambiarModo onConfirmar={volver} />
      </div>

      <div key={`c${r}`} className="gc-entra mb-3">
        <div key={sacude} className={`ki-consigna flex items-center gap-2 rounded-2xl bg-amber-50 p-3 ${sacude ? 'gc-sacude' : ''}`}>
          <BotonEscuchar texto={rondas[r].consigna} etiqueta="Escuchar la consigna" />
          <h2 className="flex-1 text-center text-xl leading-snug font-black text-amber-950 sm:text-2xl">
            <PartyPopper className="mr-1 inline size-6 align-[-4px] text-rose-600" aria-hidden="true" />
            {rondas[r].consigna}
          </h2>
        </div>
      </div>

      <Escenario
        camara={camara}
        onSinCamara={pasarATocar}
        onEstado={(e) => (camEstado.current = e)}
        claseEscena="escenario esc-llena [--ratio:1.333] [--reservado:21rem]"
      >
        {(c) => {
          cursorRef.current = c;
          return (
            <>
              {/* nubes decorativas */}
              <span className="gc-nube pointer-events-none absolute top-[8%] left-[6%] h-[9%] w-[22%] rounded-full bg-[#ffffff]/70" aria-hidden="true" />
              <span className="gc-nube pointer-events-none absolute top-[22%] right-[8%] h-[7%] w-[16%] rounded-full bg-[#ffffff]/60 [animation-delay:-3s]" aria-hidden="true" />
              {globos.map((g) =>
                g.vivo ? (
                  <div
                    key={`${r}-${g.id}`}
                    ref={(n) => {
                      if (n) nodos.current[g.id] = n;
                      else delete nodos.current[g.id];
                    }}
                    className="pointer-events-none absolute will-change-[top]"
                    style={{ left: `${g.x * 100}%`, top: `${g.y * 100}%`, width: '19%', transform: 'translate(-50%,-50%)' }}
                  >
                    <div className="gc-globo relative" style={{ animationDelay: `${-(g.id % 4) * 0.4}s` }}>
                      <div
                        className="gc-cuerpo flex aspect-[0.85] w-full items-center justify-center rounded-[50%_50%_50%_50%/60%_60%_40%_40%] px-1.5 text-center text-sm leading-tight font-black break-words text-[#ffffff] shadow-lg sm:text-xl"
                        style={{
                          background: `radial-gradient(circle at 30% 25%, rgba(255,255,255,.45), rgba(255,255,255,0) 32%), ${g.color}`,
                          textShadow: '0 1px 2px rgba(0,0,0,.45)',
                        }}
                      >
                        {g.t}
                      </div>
                      <svg viewBox="0 0 20 30" className="mx-auto -mt-0.5 h-[1.6em] w-[1em] sm:h-[2.2em]" aria-hidden="true">
                        <path d="M7 0 L13 0 L10 5 Z" fill={g.color} />
                        <path d="M10 5 Q6 12 10 18 T10 30" stroke="#475569" strokeWidth="1.2" fill="none" />
                      </svg>
                    </div>
                  </div>
                ) : null,
              )}
              {explosiones.map((e) => (
                <span key={e.id} className="pointer-events-none absolute" style={{ left: `${e.x * 100}%`, top: `${e.y * 100}%` }} aria-hidden="true">
                  <span
                    className="gc-pum absolute size-16 -translate-x-1/2 -translate-y-1/2 rounded-full border-4 sm:size-24"
                    style={{ borderColor: e.color }}
                  />
                  <Chispas x={0} y={0} color={e.texto ? e.color : '#64748b'} texto={e.texto} />
                  {!e.texto && <span className="gc-x absolute -translate-x-1/2 -translate-y-1/2 text-4xl font-black text-[#dc2626]">✗</span>}
                </span>
              ))}
            </>
          );
        }}
      </Escenario>

      <p
        role="status"
        aria-live="assertive"
        className={`mt-3 min-h-7 text-center text-lg font-black ${aviso?.tipo === 'ok' ? 'text-emerald-600' : aviso?.tipo === 'mal' ? 'text-rose-600' : 'text-suave'}`}
      >
        {aviso?.texto || (camara ? 'Apunta con el dedo índice (o junta pulgar e índice) para reventar.' : 'Toca el globo correcto para reventarlo.')}
      </p>
      <p className="sr-only">Globos en pantalla: {globos.filter((g) => g.vivo).map((g) => g.t).join(', ')}.</p>

      <style>{`
        @keyframes gc-entra { from { opacity: 0; transform: translateY(-14px) scale(.94) } 70% { opacity: 1; transform: translateY(2px) scale(1.02) } to { opacity: 1; transform: none } }
        .gc-entra { animation: gc-entra .5s cubic-bezier(.34,1.56,.64,1) backwards }
        @keyframes gc-sacude { 0%,100% { transform: translateX(0) } 20% { transform: translateX(-9px) rotate(-1.5deg) } 45% { transform: translateX(8px) rotate(1.5deg) } 70% { transform: translateX(-4px) } 85% { transform: translateX(2px) } }
        .gc-sacude { animation: gc-sacude .45s ease-in-out }
        @keyframes gc-globo { 0%,100% { transform: rotate(-4deg) } 50% { transform: rotate(4deg) } }
        .gc-globo { transform-origin: 50% 100%; animation: gc-globo 2.4s ease-in-out infinite }
        @keyframes gc-nube { 0%,100% { transform: translateX(0) } 50% { transform: translateX(14px) } }
        .gc-nube { animation: gc-nube 8s ease-in-out infinite }
        /* El centrado lo da la propiedad «translate» de Tailwind (-translate-x/y-1/2): aquí solo se escala con transform. */
        @keyframes gc-pum { from { transform: scale(.4); opacity: 1 } to { transform: scale(1.6); opacity: 0 } }
        .gc-pum { animation: gc-pum .5s ease-out forwards }
        @keyframes gc-x { 0% { transform: scale(.3); opacity: 0 } 30% { transform: scale(1.25); opacity: 1 } 100% { transform: translateY(-40%) scale(1); opacity: 0 } }
        .gc-x { animation: gc-x .85s ease-out forwards }
        @keyframes gc-infla { from { opacity: 0; transform: scale(.2) } 60% { opacity: 1; transform: scale(1.12, .94) } 80% { transform: scale(.96, 1.04) } to { opacity: 1; transform: none } }
        /* Estilo infantil (celeste): tarjeta, consigna en cinta, chips amarillos, cielo brillante y globos con brillo y borde blanco. */
        ${cssMarcoInfantil('ki-globos', PALETAS.celeste)}
        .ki-globos .ki-consigna h2 svg { color: #fde047; }
        .ki-globos .escenario > .bg-gradient-to-br { background: linear-gradient(180deg, #38bdf8 0%, #7dd3fc 38%, #e0f2fe 78%, #bbf7d0 100%); }
        .tarjeta.ki-globos > div > button.chip { background: var(--color-superficie); color: var(--color-tinta); box-shadow: inset 0 0 0 2px #7dd3fc, 0 7px 16px -5px #7dd3fc; }
        .tarjeta.ki-globos > div > button.chip.bg-amber-100 { background: #fff; color: #3730a3; box-shadow: inset 0 0 0 2px #c7d2fe, 0 7px 16px -5px #a5b4fc; }
        .ki-globos .gc-cuerpo { box-shadow: 0 0 0 3px rgba(255, 255, 255, .8), inset 0 -8px 0 rgba(0, 0, 0, .14), 0 10px 22px -8px rgba(15, 23, 42, .2); animation: gc-infla .55s cubic-bezier(.34,1.56,.64,1) backwards; }
        .ki-globos .gc-pum { border-width: 6px; }
        @media (prefers-reduced-motion: reduce) {
          .gc-entra, .gc-sacude, .gc-globo, .gc-nube, .gc-pum, .gc-x, .ki-globos .gc-cuerpo { animation: none }
          .gc-pum { opacity: 0 }
        }
      `}</style>
    </div>
  );
}

export default function GlobosCamara({ actividad, onComplete }) {
  const [partida, setPartida] = useState(0);
  return (
    <ModoCamara
      actividad={actividad}
      etiqueta="Revienta los globos"
      instruccion="Revienta solo los globos que cumplen la consigna."
      icono={PartyPopper}
      color={COLOR}
      reglas={['3 vidas', 'Rapidez = más puntos', 'Racha = combo']}
      sinTarjeta
    >
      {(p) => <Juego key={partida} actividad={actividad} onComplete={onComplete} onRepetir={() => setPartida((n) => n + 1)} {...p} />}
    </ModoCamara>
  );
}
