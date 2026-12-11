import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Camera, Flame, Hand, RotateCcw, Smile } from 'lucide-react';
import Boton from '../../ui/componentes/Boton.jsx';
import { BotonEscuchar } from '../../ui/componentes/Comunes.jsx';
import Confetti from '../../ui/componentes/Confetti.jsx';
import { sonar, vibrar } from '../../ui/sonido.js';
import { Chispas, FinJuego, Marcador, useCuentaRegresiva } from '../games/comun.jsx';
import ModoCamara, { BotonCambiarModo } from './Escenario.jsx';
import { precargarRostro, useRostro } from './useRostro.js';
import { crearFiltro } from '../../dominio/camara/filtro.js';
import { puntosAcierto } from '../../dominio/camara/puntuacion.js';
import { SEGUNDOS_BOCA, VIDAS_BOCA, aperturaDe, bocaEnEscena, burbujaBajo, crearLectorBoca, leerBoca, posicionesBurbujas, rondasBoca } from '../../dominio/juegos/bocaLogica.js';

// Come la respuesta
// Las respuestas flotan en burbujas sobre la imagen de la cámara. Un monstruito sigue la boca del estudiante:
// la lleva hasta la burbuja correcta y abre la boca para comérsela. Abrir la boca fuera de una burbuja no hace nada.
// Correcta: puntos (rapidez y racha); incorrecta: una vida menos y la burbuja desaparece. 3 vidas, 20 s por ronda.
// Sin cámara: toca la burbuja (o usa las teclas 1–4).
//
// { tipo: "camara-boca", titulo, instruccion?, rondas: [{ pregunta, opciones: [2..4], correcta, explicacion? }] }

const COLOR = '#db2777';
const PAUSA_MS = 1500;
const MENSAJES = {
  cargando: 'Preparando la cámara…',
  sinCara: 'No veo tu cara: ponte frente a la cámara, con buena luz.',
  listo: 'Lleva tu boca a la respuesta correcta y ábrela: ¡ñam!',
};
const COLORES_BURBUJA = ['#0ea5e9', '#f59e0b', '#10b981', '#8b5cf6'];

function Juego({ actividad, camara, pasarATocar, volver, onComplete, onRepetir }) {
  const rondas = useMemo(() => rondasBoca(actividad), [actividad]);
  const total = rondas.length;
  const [fase, setFase] = useState('juego'); // juego | fin
  const [i, setI] = useState(0);
  const [vidas, setVidas] = useState(VIDAS_BOCA);
  const [puntos, setPuntos] = useState(0);
  const [aciertos, setAciertos] = useState(0);
  const [racha, setRacha] = useState(0);
  const [mejorRacha, setMejorRacha] = useState(0);
  const [comidas, setComidas] = useState([]); // índices de burbujas incorrectas ya comidas en esta ronda
  const [resultado, setResultado] = useState(null); // { k, ok } al terminar la ronda
  const [aviso, setAviso] = useState(null);
  const [lectura, setLectura] = useState('cargando');
  const [chispa, setChispa] = useState(null);
  const [confeti, setConfeti] = useState(0);
  const ronda = rondas[i];
  const burbujas = useMemo(() => (ronda ? posicionesBurbujas(ronda.opciones.length) : []), [ronda]);

  const bloqueado = useRef(false);
  const fraccion = useRef(1);
  const lector = useRef(crearLectorBoca());
  const filtros = useRef({ x: crearFiltro({ minCorte: 1.2, beta: 4 }), y: crearFiltro({ minCorte: 1.2, beta: 4 }) });
  const cursor = useRef(null);
  const caraCerrada = useRef(null);
  const caraAbierta = useRef(null);
  const nodos = useRef([]); // botones de las burbujas (para resaltar la que está bajo la boca)
  const activas = useRef([]); // { x, y, activa } que lee el bucle de la cámara
  const bajoAnterior = useRef(-1);
  activas.current = burbujas.map((b, k) => ({ ...b, activa: !resultado && !comidas.includes(k) }));

  // Fluidez: cada lectura de la cámara mueve el monstruito y el resaltado directo en el DOM (sin re-render).
  const comerRef = useRef(() => {});
  const alRostro = useCallback((r, t) => {
    const pos = r && bocaEnEscena(r.puntos);
    if (!pos) {
      if (cursor.current) cursor.current.style.opacity = '0.35';
      setLectura('sinCara');
      return;
    }
    const x = filtros.current.x.filtrar(pos.x, t);
    const y = filtros.current.y.filtrar(pos.y, t);
    const boca = leerBoca(lector.current, aperturaDe(r.gestos, r.puntos));
    if (cursor.current) {
      cursor.current.style.opacity = '1';
      cursor.current.style.left = `${x * 100}%`;
      cursor.current.style.top = `${y * 100}%`;
    }
    if (caraCerrada.current) caraCerrada.current.style.display = boca.abierta ? 'none' : '';
    if (caraAbierta.current) caraAbierta.current.style.display = boca.abierta ? '' : 'none';
    const k = burbujaBajo(x, y, activas.current);
    if (k !== bajoAnterior.current) {
      nodos.current[bajoAnterior.current]?.removeAttribute('data-bajo');
      nodos.current[k]?.setAttribute('data-bajo', '');
      bajoAnterior.current = k;
    }
    setLectura('listo');
    if (boca.recienAbierta && k >= 0) comerRef.current(k);
  }, []);
  const { videoRef, estado: camEstado, error, iniciar, detener } = useRostro(alRostro);

  useEffect(() => {
    if (!camara) return undefined;
    iniciar();
    return detener;
  }, [camara, iniciar, detener]);

  const relojActivo = total > 0 && fase === 'juego' && !resultado && (!camara || camEstado === 'activo');
  const tiempo = useCuentaRegresiva(SEGUNDOS_BOCA, relojActivo, () => agotar(), i);
  fraccion.current = tiempo ?? 1;

  const siguiente = (vidasRestantes, espera = PAUSA_MS) => {
    setTimeout(() => {
      bloqueado.current = false;
      nodos.current[bajoAnterior.current]?.removeAttribute('data-bajo');
      bajoAnterior.current = -1;
      setResultado(null);
      setComidas([]);
      setAviso(null);
      setChispa(null);
      if (vidasRestantes <= 0 || i + 1 >= total) setFase('fin');
      else setI(i + 1);
    }, espera);
  };

  const comer = (k) => {
    if (bloqueado.current || fase !== 'juego' || !ronda || comidas.includes(k)) return;
    const opcion = ronda.opciones[k];
    if (!opcion) return;
    const extra = ronda.explicacion ? ` ${ronda.explicacion}` : '';
    if (opcion.correcta) {
      bloqueado.current = true;
      const nuevaRacha = racha + 1;
      const ganados = puntosAcierto({ base: 100, rapidez: fraccion.current, racha: nuevaRacha });
      sonar(nuevaRacha >= 3 ? 'racha' : 'correcto');
      vibrar([90, 60, 160]);
      setResultado({ k, ok: true });
      setAciertos((a) => a + 1);
      setRacha(nuevaRacha);
      setMejorRacha((m) => Math.max(m, nuevaRacha));
      setPuntos((p) => p + ganados);
      setChispa({ id: Date.now(), k, texto: `+${ganados}` });
      setAviso({ tipo: 'ok', texto: `¡Ñam! ¡Correcto! +${ganados}${extra}` });
      if (nuevaRacha % 3 === 0 || i + 1 >= total) setConfeti((c) => c + 1);
      siguiente(vidas, extra ? PAUSA_MS + 1200 : PAUSA_MS);
      return;
    }
    const v = vidas - 1;
    sonar('incorrecto');
    vibrar([100, 50, 100]);
    setVidas(v);
    setRacha(0);
    setComidas((c) => [...c, k]);
    if (v <= 0) {
      bloqueado.current = true;
      setResultado({ k, ok: false });
      setAviso({ tipo: 'mal', texto: `¡Puaj! «${opcion.texto}» no era.` });
      siguiente(0, PAUSA_MS + 600);
    } else {
      setAviso({ tipo: 'mal', texto: `¡Puaj! «${opcion.texto}» no era. ¡Busca otra!` });
    }
  };
  comerRef.current = comer;

  function agotar() {
    if (bloqueado.current || fase !== 'juego' || !ronda) return;
    bloqueado.current = true;
    const v = vidas - 1;
    const correcta = ronda.opciones.find((o) => o.correcta)?.texto;
    sonar('incorrecto');
    setVidas(v);
    setRacha(0);
    setResultado({ k: -1, ok: false });
    setAviso({ tipo: 'mal', texto: `¡Se acabó el tiempo! La correcta es «${correcta}».` });
    siguiente(v, PAUSA_MS + 900);
  }

  // Teclado: 1–4 comen la burbuja de ese número (en los dos modos).
  useEffect(() => {
    if (fase !== 'juego') return undefined;
    const tecla = (e) => {
      const n = Number(e.key);
      if (Number.isInteger(n) && n >= 1 && n <= 4) comerRef.current(n - 1);
    };
    window.addEventListener('keydown', tecla);
    return () => window.removeEventListener('keydown', tecla);
  }, [fase]);

  if (!total) return <p className="tarjeta text-center font-bold">Esta actividad no tiene preguntas con dos o más respuestas.</p>;

  if (fase === 'fin')
    return (
      <FinJuego
        aciertos={aciertos}
        total={total}
        puntos={puntos}
        mensaje={vidas <= 0 ? '¡Se acabaron las vidas!' : `¡Qué buen apetito!${mejorRacha > 1 ? ` Mejor racha: ${mejorRacha} seguidas.` : ''}`}
        onRepetir={onRepetir}
        onContinuar={() => onComplete({ aciertos, total, detalle: { puntos, mejorRacha, vidas, modo: camara ? 'camara' : 'toque' } })}
      />
    );

  const mensaje =
    aviso?.texto ||
    (!camara
      ? 'Toca la burbuja con la respuesta correcta (o usa las teclas 1–4).'
      : camEstado === 'activo'
        ? MENSAJES[lectura] || MENSAJES.listo
        : camEstado === 'error'
          ? 'La cámara no está disponible: reintenta o juega tocando.'
          : MENSAJES.cargando);

  return (
    <div className="tarjeta overflow-hidden">
      <Confetti key={confeti} activo={confeti > 0} />
      <Marcador puntos={puntos} vidas={vidas} combo={racha} tiempo={tiempo} progreso={`${i + 1}/${total}`} />

      <div className="mb-3 flex flex-wrap items-center gap-2 text-xs font-bold">
        {racha > 1 && (
          <span key={racha} className="chip animate-pop bg-orange-100 text-orange-800">
            <Flame className="size-4" aria-hidden="true" /> ¡{racha} seguidas!
          </span>
        )}
        <span className="flex-1" />
        <BotonCambiarModo onConfirmar={volver} />
      </div>

      <div key={`p${i}`} className="cr-entra mb-3 flex items-center gap-2 rounded-2xl bg-pink-50 p-3">
        <BotonEscuchar texto={ronda.pregunta} etiqueta="Escuchar la pregunta" />
        <h2 className="flex-1 text-center text-2xl leading-snug font-black text-pink-950 sm:text-3xl">{ronda.pregunta}</h2>
      </div>

      {/* Misma estructura que los demás juegos con cámara: index.css le da todo el alto libre, siempre 4:3. */}
      <div className="esc-camara">
        <div className="esc-area">
          <div className="escenario esc-llena relative aspect-[4/3] overflow-hidden rounded-3xl bg-gradient-to-b from-[#831843] to-[#1e1b4b] [container-type:size] [--ratio:1.333]">
            {camara && <video ref={videoRef} playsInline muted className="absolute inset-0 size-full -scale-x-100 object-cover opacity-80" aria-hidden="true" />}

            {ronda.opciones.map((o, k) => {
              const b = burbujas[k];
              const comida = comidas.includes(k);
              const marcada = resultado && (resultado.k === k || (!resultado.ok && o.correcta));
              if (comida && !marcada) return null;
              const tono = !marcada ? 'text-[#ffffff]' : o.correcta ? 'cr-salta bg-[#10b981] text-[#ffffff]' : 'cr-sacude bg-[#e11d48] text-[#ffffff]';
              return (
                <button
                  key={`${i}-${k}`}
                  ref={(n) => {
                    nodos.current[k] = n;
                  }}
                  type="button"
                  onClick={() => comer(k)}
                  disabled={Boolean(resultado) || comida}
                  aria-label={`Respuesta ${k + 1}: ${o.texto}`}
                  className={`cr-burbuja absolute z-10 flex min-h-[16cqw] w-[30cqw] -translate-x-1/2 -translate-y-1/2 items-center justify-center rounded-[8cqw] border-[0.8cqw] border-[#ffffffd9] px-[2cqw] py-[1.5cqw] text-center leading-tight font-black shadow-xl ${tono}`}
                  style={{ left: `${b.x * 100}%`, top: `${b.y * 100}%`, background: marcada ? undefined : `${COLORES_BURBUJA[k % 4]}e6`, animationDelay: `${k * -0.7}s` }}
                >
                  <span aria-hidden="true" className="absolute -top-[2.2cqw] -left-[1cqw] flex size-[5cqw] items-center justify-center rounded-full bg-[#ffffff] text-[2.6cqw] text-[#1e1b4b] shadow">
                    {k + 1}
                  </span>
                  <span className="text-[clamp(.85rem,4cqw,2.4rem)] break-words">{o.texto}</span>
                  {chispa?.k === k && <Chispas key={chispa.id} x="50%" y="40%" color={COLOR} texto={chispa.texto} />}
                </button>
              );
            })}

            {/* Monstruito que sigue la boca del estudiante */}
            {camara && camEstado === 'activo' && (
              <div ref={cursor} className="pointer-events-none absolute top-1/2 left-1/2 z-20 -translate-x-1/2 -translate-y-1/2 transition-opacity" aria-hidden="true">
                <span className="flex size-[13cqw] items-center justify-center rounded-full border-[0.8cqw] border-[#ffffff] bg-[#db2777] text-[8cqw] leading-none shadow-[0_0_3cqw_#f472b6]">
                  <span ref={caraCerrada}>😐</span>
                  <span ref={caraAbierta} style={{ display: 'none' }}>
                    😮
                  </span>
                </span>
              </div>
            )}

            {camara && camEstado !== 'activo' && (
              <div className="absolute inset-0 z-30 flex items-center justify-center bg-[#1e1b4bcc] p-4 text-center text-white">
                {camEstado === 'error' ? (
                  <div className="max-w-sm space-y-3">
                    <p className="flex items-start gap-2 text-sm font-bold">
                      <Camera className="mt-0.5 size-5 shrink-0" aria-hidden="true" /> {error}
                    </p>
                    <div className="flex flex-wrap justify-center gap-2">
                      <Boton variante="secundario" onClick={() => iniciar()}>
                        <RotateCcw className="size-4" aria-hidden="true" /> Reintentar
                      </Boton>
                      <Boton onClick={pasarATocar}>
                        <Hand className="size-4" aria-hidden="true" /> Jugar tocando
                      </Boton>
                    </div>
                  </div>
                ) : (
                  <p className="font-bold">
                    <Smile className="mx-auto mb-2 size-10 animate-pulse" aria-hidden="true" />
                    Preparando la cámara…
                  </p>
                )}
              </div>
            )}
          </div>
        </div>
      </div>

      <p
        role="status"
        aria-live="polite"
        className={`mt-3 min-h-7 text-center text-lg font-black ${aviso?.tipo === 'ok' ? 'text-emerald-600' : aviso?.tipo === 'mal' ? 'text-rose-600' : 'text-suave'}`}
      >
        {mensaje}
      </p>

      <style>{`
        @keyframes cr-entra { from { opacity: 0; transform: translateY(-8px) scale(.97) } to { opacity: 1; transform: none } }
        .cr-entra { animation: cr-entra .35s ease-out both }
        @keyframes cr-flota { 0%,100% { translate: -50% -50% } 50% { translate: -50% calc(-50% - 1.2cqw) } }
        .cr-burbuja { animation: cr-flota 2.4s ease-in-out infinite; transition: box-shadow .15s, scale .15s }
        .cr-burbuja[data-bajo] { scale: 1.08; box-shadow: 0 0 0 1cqw #facc15, 0 0 4cqw #facc15 }
        @keyframes cr-sacude { 0%,100% { rotate: 0deg } 25% { rotate: -6deg } 60% { rotate: 5deg } }
        .cr-sacude { animation: cr-sacude .45s ease-in-out }
        @keyframes cr-salta { 0% { scale: 1 } 40% { scale: 1.15 } 100% { scale: 1 } }
        .cr-salta { animation: cr-salta .45s cubic-bezier(.34,1.56,.64,1) }
        @media (prefers-reduced-motion: reduce) { .cr-entra, .cr-burbuja, .cr-sacude, .cr-salta { animation: none } }
      `}</style>
    </div>
  );
}

export default function ComeRespuesta({ actividad, onComplete }) {
  const [partida, setPartida] = useState(0);
  return (
    <ModoCamara
      actividad={actividad}
      etiqueta="Come la respuesta"
      instruccion={actividad.instruccion || 'Lleva tu boca hasta la respuesta correcta y ábrela para comértela.'}
      icono={Smile}
      color={COLOR}
      reglas={[`${VIDAS_BOCA} vidas`, 'Abre la boca para comer', 'Rapidez = más puntos']}
      sinTarjeta
      precargar={precargarRostro}
    >
      {(p) => <Juego key={partida} actividad={actividad} onComplete={onComplete} onRepetir={() => setPartida((n) => n + 1)} {...p} />}
    </ModoCamara>
  );
}
