import { useEffect, useRef, useState } from 'react';
import { Camera, Flame, Hand, Repeat } from 'lucide-react';
import { BotonEscuchar } from '../../ui/componentes/Comunes.jsx';
import Confetti from '../../ui/componentes/Confetti.jsx';
import { sonar, vibrar } from '../../ui/sonido.js';
import { Chispas, FinJuego, Marcador, useCuentaRegresiva } from '../games/comun.jsx';
import ModoCamara, { Escenario } from './Escenario.jsx';
import { puntosAcierto } from '../../dominio/camara/puntuacion.js';

// Cuenta con tus dedos
// Cada reto pide un número (0-10). Con cámara: muéstralo con los dedos y sostenlo 1 segundo.
// Sin cámara (o si se niega el permiso): toca el número.
//
// { tipo: "camara-dedos", titulo, retos: [{ pregunta, respuesta: 0..10 }] }
//
// Vidas: 3. Con cámara solo se pierde una vida si se acaba el tiempo del reto (la detección pasa por
// números intermedios mientras se forman los dedos, así que no se castiga "ver" un número equivocado).
// Tocando, cada número equivocado quita una vida (y se puede volver a intentar el mismo reto).
// aciertos = retos resueltos (misma semántica de siempre); al quedarse sin vidas, los retos restantes no cuentan.

const ESTABLE_MS = 1000; // hay que sostener el número 1 segundo
const SEG_CAMARA = 20; // tiempo por reto con cámara (formar la mano + sostener)
const SEG_TOQUE = 15; // tiempo por reto tocando
const PAUSA_MS = 1300;
const COLOR = '#f59e0b';

function Juego({ actividad, camara, pasarATocar, volver, onComplete, onRepetir }) {
  const retos = actividad.retos || [];
  const total = retos.length;
  const [fase, setFase] = useState('juego'); // juego | fin
  const [i, setI] = useState(0);
  const [vidas, setVidas] = useState(3);
  const [puntos, setPuntos] = useState(0);
  const [aciertos, setAciertos] = useState(0);
  const [racha, setRacha] = useState(0);
  const [mejorRacha, setMejorRacha] = useState(0);
  const [fallos, setFallos] = useState(0);
  const [agotados, setAgotados] = useState(0);
  const [aviso, setAviso] = useState(null); // { tipo: 'ok' | 'mal', texto }
  const [ok, setOk] = useState(false);
  const [pausa, setPausa] = useState(false);
  const [progreso, setProgreso] = useState(0);
  const [viendo, setViendo] = useState(-1);
  const [camEstado, setCamEstado] = useState('inactivo');
  const [sacude, setSacude] = useState(0);
  const [chispa, setChispa] = useState(null);
  const [confeti, setConfeti] = useState(0);
  const cursorRef = useRef(null);
  const desde = useRef(null);
  const bloqueado = useRef(false);
  const fraccion = useRef(1);
  const reto = retos[i];
  const segundos = camara ? SEG_CAMARA : SEG_TOQUE;

  const relojActivo = total > 0 && fase === 'juego' && !ok && !pausa && (!camara || camEstado === 'activo');
  const tiempo = useCuentaRegresiva(segundos, relojActivo, () => agotar(), i);
  fraccion.current = tiempo ?? 1;

  const siguiente = (vidasRestantes) => {
    setTimeout(() => {
      bloqueado.current = false;
      desde.current = null;
      setOk(false);
      setPausa(false);
      setProgreso(0);
      setAviso(null);
      setChispa(null);
      if (vidasRestantes <= 0 || i + 1 >= total) setFase('fin');
      else setI(i + 1);
    }, PAUSA_MS);
  };

  const acertar = () => {
    if (bloqueado.current) return;
    bloqueado.current = true;
    const nuevaRacha = racha + 1;
    const ganados = puntosAcierto({ base: 100, rapidez: fraccion.current, racha: nuevaRacha });
    sonar(nuevaRacha >= 3 ? 'racha' : 'correcto');
    vibrar([90, 60, 160]);
    setOk(true);
    setAciertos((a) => a + 1);
    setRacha(nuevaRacha);
    setMejorRacha((m) => Math.max(m, nuevaRacha));
    setPuntos((p) => p + ganados);
    setChispa({ id: Date.now(), texto: `+${ganados}` });
    setAviso({ tipo: 'ok', texto: nuevaRacha > 1 ? `¡Correcto! +${ganados} · racha ×${nuevaRacha}` : `¡Correcto! +${ganados}` });
    if (nuevaRacha % 3 === 0 || i + 1 >= total) setConfeti((c) => c + 1);
    siguiente(vidas);
  };

  function agotar() {
    if (bloqueado.current || fase !== 'juego') return;
    bloqueado.current = true;
    const v = vidas - 1;
    sonar('incorrecto');
    vibrar([100, 50, 100]);
    setVidas(v);
    setRacha(0);
    setAgotados((n) => n + 1);
    setPausa(true);
    setSacude((n) => n + 1);
    setAviso({ tipo: 'mal', texto: `¡Se acabó el tiempo! La respuesta era ${reto.respuesta}.` });
    siguiente(v);
  }

  const elegir = (n) => {
    if (bloqueado.current || fase !== 'juego') return;
    if (n === reto.respuesta) return acertar();
    const v = vidas - 1;
    sonar('incorrecto');
    vibrar([100, 50, 100]);
    setVidas(v);
    setRacha(0);
    setFallos((f) => f + 1);
    setSacude((s) => s + 1);
    if (v <= 0) {
      bloqueado.current = true;
      setPausa(true);
      setAviso({ tipo: 'mal', texto: `${n} no es. La respuesta era ${reto.respuesta}.` });
      siguiente(0);
    } else {
      setAviso({ tipo: 'mal', texto: `${n} no es. ¡Prueba otra vez! Te ${v === 1 ? 'queda 1 vida' : `quedan ${v} vidas`}.` });
    }
  };

  // La lectura de la cámara se hace en un intervalo: siempre debe llamar a la versión actual de acertar.
  const acertarRef = useRef(acertar);
  acertarRef.current = acertar;

  useEffect(() => {
    if (!camara || fase !== 'juego' || !reto) return undefined;
    const t = setInterval(() => {
      const c = cursorRef.current?.current;
      if (!c || bloqueado.current) return;
      const n = c.visible ? c.dedos : -1;
      setViendo(n);
      if (n === reto.respuesta) {
        desde.current ??= Date.now();
        const p = Math.min(1, (Date.now() - desde.current) / ESTABLE_MS);
        setProgreso(p);
        if (p >= 1) acertarRef.current();
      } else {
        desde.current = null;
        setProgreso(0);
      }
    }, 100);
    return () => clearInterval(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [camara, i, fase]);

  // Teclado (modo táctil): las teclas 0-9 eligen el número
  useEffect(() => {
    if (camara || fase !== 'juego' || !reto) return undefined;
    const tecla = (e) => {
      if (/^[0-9]$/.test(e.key) && !e.altKey && !e.ctrlKey && !e.metaKey) elegir(Number(e.key));
    };
    window.addEventListener('keydown', tecla);
    return () => window.removeEventListener('keydown', tecla);
  });

  if (!total) return <p className="tarjeta text-center font-bold">Esta actividad no tiene retos configurados.</p>;

  if (fase === 'fin')
    return (
      <FinJuego
        aciertos={aciertos}
        total={total}
        puntos={puntos}
        mensaje={vidas <= 0 ? '¡Se acabaron las vidas!' : `¡Lo lograste!${mejorRacha > 1 ? ` Mejor racha: ${mejorRacha} seguidos.` : ''}`}
        onRepetir={onRepetir}
        onContinuar={() =>
          onComplete({ aciertos, total, detalle: { puntos, mejorRacha, fallos, agotados, vidas, modo: camara ? 'camara' : 'toque' } })
        }
      />
    );

  const anillo = ok ? 1 : progreso;
  const R = 44;
  const C = 2 * Math.PI * R;

  return (
    <div className="tarjeta overflow-hidden">
      <Confetti key={confeti} activo={confeti > 0} />
      <Marcador puntos={puntos} vidas={vidas} combo={racha} tiempo={tiempo} progreso={`${i + 1}/${total}`} />

      <div className="mb-3 flex flex-wrap items-center gap-2 text-xs font-bold">
        <span className="chip bg-sky-100 text-sky-800">
          {camara ? <Camera className="size-4" aria-hidden="true" /> : <Hand className="size-4" aria-hidden="true" />}
          {camara ? 'Muestra los dedos y sostén 1 segundo' : 'Toca el número (o usa las teclas 0-9)'}
        </span>
        {racha > 1 && (
          <span key={racha} className="chip animate-pop bg-orange-100 text-orange-800">
            <Flame className="size-4" aria-hidden="true" /> ¡{racha} seguidos!
          </span>
        )}
        <span className="flex-1" />
        <button type="button" onClick={volver} className="chip min-h-12 bg-slate-100 text-suave hover:bg-slate-200">
          <Repeat className="size-4" aria-hidden="true" /> Cambiar modo
        </button>
      </div>

      <div key={`p${i}`} className="cd-entra mb-3">
        <div key={sacude} className={`flex items-center gap-2 rounded-2xl bg-amber-50 p-3 ${sacude ? 'cd-sacude' : ''}`}>
          <BotonEscuchar texto={reto.pregunta} etiqueta="Escuchar el reto" />
          <h2 className="flex-1 text-center text-2xl leading-snug font-black text-amber-950 sm:text-3xl">{reto.pregunta}</h2>
        </div>
      </div>

      {camara ? (
        <Escenario camara manos={2} onSinCamara={pasarATocar} onEstado={setCamEstado} claseEscena="escenario [--ratio:1.333] [--max:42rem] [--reservado:21rem]">
          {(c) => {
            cursorRef.current = c;
            return (
              <div className="pointer-events-none absolute inset-0 z-10 flex items-center justify-center">
                <div key={sacude} className={`relative flex aspect-square w-[38%] items-center justify-center ${sacude && !ok ? 'cd-sacude' : ''} ${ok ? 'cd-salta' : ''}`}>
                  <svg viewBox="0 0 100 100" className="absolute inset-0 size-full -rotate-90" aria-hidden="true">
                    <circle cx="50" cy="50" r={R} fill="#ffffff" fillOpacity="0.85" stroke="#cbd5e1" strokeWidth="7" />
                    <circle
                      cx="50"
                      cy="50"
                      r={R}
                      fill="none"
                      stroke={ok ? '#059669' : '#f59e0b'}
                      strokeWidth="7"
                      strokeLinecap="round"
                      strokeDasharray={C}
                      strokeDashoffset={C * (1 - anillo)}
                      style={{ transition: 'stroke-dashoffset .1s linear' }}
                    />
                  </svg>
                  <span className="relative text-center leading-none font-black text-[#1e293b]">
                    {viendo >= 0 ? (
                      <>
                        <span className="block text-[clamp(2.5rem,9vw,5rem)] tabular-nums">{viendo}</span>
                        <span className="block text-xs sm:text-sm">{ok ? '¡Eso es!' : 'dedos'}</span>
                      </>
                    ) : (
                      <span className="block px-2 text-sm sm:text-base">
                        <span className="cd-mano block text-4xl sm:text-5xl" aria-hidden="true">🖐️</span>
                        Muestra tus manos
                      </span>
                    )}
                  </span>
                  {chispa && <Chispas key={chispa.id} x="50%" y="50%" color={COLOR} texto={chispa.texto} />}
                </div>
              </div>
            );
          }}
        </Escenario>
      ) : (
        <div className="relative">
          <div className="grid grid-cols-4 gap-2 sm:grid-cols-6" role="group" aria-label="Elige el número">
            {Array.from({ length: 11 }, (_, n) => {
              const bien = ok && n === reto.respuesta;
              return (
                <button
                  key={n}
                  type="button"
                  disabled={ok || pausa}
                  onClick={() => elegir(n)}
                  className={`min-h-14 rounded-2xl border-2 text-2xl font-black tabular-nums transition active:translate-y-1 active:shadow-none disabled:opacity-60 sm:min-h-16 sm:text-3xl ${
                    bien
                      ? 'cd-salta border-emerald-600 bg-emerald-500 text-white shadow-[0_4px_0_0_#047857]'
                      : 'border-amber-300 bg-amber-50 text-amber-950 shadow-[0_4px_0_0_#d97706] hover:bg-amber-100'
                  }`}
                  aria-label={`${n}`}
                >
                  {n}
                </button>
              );
            })}
          </div>
          {chispa && <Chispas key={chispa.id} x="50%" y="40%" color={COLOR} texto={chispa.texto} />}
        </div>
      )}

      <p
        role="status"
        aria-live="assertive"
        className={`mt-3 min-h-7 text-center text-lg font-black ${aviso?.tipo === 'ok' ? 'text-emerald-600' : aviso?.tipo === 'mal' ? 'text-rose-600' : 'text-suave'}`}
      >
        {aviso?.texto || (camara ? (viendo >= 0 ? `Veo ${viendo}. Sostén la cantidad correcta 1 segundo.` : 'Muestra tus manos a la cámara.') : '¿Qué número es?')}
      </p>

      <style>{`
        @keyframes cd-entra { from { opacity: 0; transform: translateY(-8px) scale(.97) } to { opacity: 1; transform: none } }
        .cd-entra { animation: cd-entra .35s ease-out both }
        @keyframes cd-sacude { 0%,100% { transform: translateX(0) } 20% { transform: translateX(-8px) } 45% { transform: translateX(7px) } 70% { transform: translateX(-4px) } }
        .cd-sacude { animation: cd-sacude .45s ease-in-out }
        @keyframes cd-salta { 0% { transform: scale(1) } 40% { transform: scale(1.15) } 100% { transform: scale(1) } }
        .cd-salta { animation: cd-salta .45s cubic-bezier(.34,1.56,.64,1) }
        @keyframes cd-mano { 0%,100% { transform: rotate(0) } 25% { transform: rotate(-14deg) } 75% { transform: rotate(14deg) } }
        .cd-mano { animation: cd-mano 1.4s ease-in-out infinite }
        @media (prefers-reduced-motion: reduce) { .cd-entra, .cd-sacude, .cd-salta, .cd-mano { animation: none } }
      `}</style>
    </div>
  );
}

export default function CuentaDedos({ actividad, onComplete }) {
  const [partida, setPartida] = useState(0);
  return (
    <ModoCamara
      actividad={actividad}
      etiqueta="Cuenta con tus dedos"
      instruccion="Muestra con tus dedos el número que pide el reto y sostenlo un segundo."
      icono={Hand}
      color={COLOR}
      reglas={['3 vidas', 'Rapidez = más puntos', 'Racha = combo']}
      sinTarjeta
    >
      {(p) => <Juego key={partida} actividad={actividad} onComplete={onComplete} onRepetir={() => setPartida((n) => n + 1)} {...p} />}
    </ModoCamara>
  );
}
