import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Camera, Crosshair, Eye, Flame, Hand, RotateCcw } from 'lucide-react';
import Boton from '../../ui/componentes/Boton.jsx';
import { BotonEscuchar } from '../../ui/componentes/Comunes.jsx';
import Confetti from '../../ui/componentes/Confetti.jsx';
import { sonar, vibrar } from '../../ui/sonido.js';
import { Chispas, FinJuego, Marcador, useCuentaRegresiva } from '../games/comun.jsx';
import ModoCamara, { BotonCambiarModo } from './Escenario.jsx';
import { precargarRostro, useRostro } from './useRostro.js';
import { crearFiltro } from '../../dominio/camara/filtro.js';
import { puntosAcierto } from '../../dominio/camara/puntuacion.js';
import {
  SEGUNDOS_MIRADA,
  VIDAS_MIRADA,
  calibrar,
  crearCalibracion,
  crearPermanencia,
  cursorDe,
  direccionDe,
  leerPermanencia,
  lugaresTarjetas,
  rondasMirada,
  soltarPermanencia,
  LECTURA_MS,
  tarjetaBajo,
} from '../../dominio/juegos/miradaLogica.js';

// Elige con la mirada
// De 2 a 4 respuestas en los bordes de la cámara. Un punto luminoso sigue hacia dónde mira el estudiante
// (cabeza + ojos); si sostiene la mirada sobre una tarjeta un momento, la elige.
// Antes de jugar mira la estrella del centro (calibración). Sin cámara: toca la respuesta o usa 1–4.
//
// { tipo: "camara-mirada", titulo, instruccion?, rondas: [{ pregunta, opciones: [2..4], correcta, explicacion? }] }

const COLOR = '#0891b2';
const PAUSA_MS = 1500;
const MENSAJES = {
  cargando: 'Preparando la cámara…',
  sinCara: 'No veo tu cara: ponte frente a la cámara, con buena luz.',
  calibrando: 'Mira la estrella del centro…',
  leyendo: 'Lee la pregunta y las respuestas…',
  listo: 'Mira la respuesta correcta y sostén la mirada.',
};

function Juego({ actividad, camara, pasarATocar, volver, onComplete, onRepetir }) {
  const rondas = useMemo(() => rondasMirada(actividad), [actividad]);
  const total = rondas.length;
  const [fase, setFase] = useState('juego'); // juego | fin
  const [i, setI] = useState(0);
  const [vidas, setVidas] = useState(VIDAS_MIRADA);
  const [puntos, setPuntos] = useState(0);
  const [aciertos, setAciertos] = useState(0);
  const [racha, setRacha] = useState(0);
  const [mejorRacha, setMejorRacha] = useState(0);
  const [resultado, setResultado] = useState(null); // { indice, ok } mientras se muestra la respuesta
  const [aviso, setAviso] = useState(null);
  const [lectura, setLectura] = useState('cargando'); // clave de MENSAJES (solo cambia cuando cambia el estado)
  const [chispa, setChispa] = useState(null);
  const [confeti, setConfeti] = useState(0);
  const bloqueado = useRef(false);
  const fraccion = useRef(1);
  const ronda = rondas[i];
  const lugares = useMemo(() => lugaresTarjetas(ronda?.opciones.length || 2), [ronda]);

  // Estado del seguimiento (refs: cambia en cada cuadro sin re-render).
  const seg = useRef({ leerHasta: 0, cal: crearCalibracion(), perm: crearPermanencia(), fx: crearFiltro({ minCorte: 0.9, beta: 4 }), fy: crearFiltro({ minCorte: 0.9, beta: 4 }) });
  const lugaresRef = useRef(lugares);
  lugaresRef.current = lugares;
  const cursor = useRef(null);
  const estrella = useRef(null);
  const relleno = useRef([]);
  const responderRef = useRef(() => {});

  const pintarRelleno = (indice, progreso) => {
    relleno.current.forEach((el, k) => {
      if (el) el.style.transform = `scaleY(${k === indice ? progreso : 0})`;
    });
  };

  const alRostro = useCallback((r, t) => {
    const s = seg.current;
    const dir = r ? direccionDe(r.puntos, r.gestos) : null;
    if (!dir) {
      if (cursor.current) cursor.current.style.opacity = '0';
      pintarRelleno(-1, 0);
      s.perm.indice = -1;
      setLectura('sinCara');
      return;
    }
    const cal = calibrar(s.cal, dir, t);
    if (!cal.centro) {
      if (estrella.current) estrella.current.style.setProperty('--avance', `${Math.round(cal.progreso * 360)}deg`);
      if (cursor.current) cursor.current.style.opacity = '0';
      setLectura('calibrando');
      return;
    }
    if (!s.leerHasta) s.leerHasta = t + LECTURA_MS; // primera pregunta: tiempo para leer
    const c = cursorDe(dir, cal.centro);
    const x = s.fx.filtrar(c.x, t);
    const y = s.fy.filtrar(c.y, t);
    if (cursor.current) {
      cursor.current.style.opacity = '1';
      cursor.current.style.left = `${x * 100}%`;
      cursor.current.style.top = `${y * 100}%`;
    }
    const leyendo = t < s.leerHasta;
    setLectura(leyendo ? 'leyendo' : 'listo');
    if (bloqueado.current || leyendo) {
      if (leyendo) s.perm.indice = -1;
      pintarRelleno(-1, 0);
      return;
    }
    const p = leerPermanencia(s.perm, tarjetaBajo({ x, y }, lugaresRef.current), t);
    pintarRelleno(p.indice, p.progreso);
    if (p.elegido >= 0) responderRef.current(p.elegido);
  }, []);
  const { videoRef, estado: camEstado, error, iniciar, detener } = useRostro(alRostro);

  useEffect(() => {
    if (!camara) return undefined;
    iniciar();
    return detener;
  }, [camara, iniciar, detener]);

  const recentrar = () => {
    const s = seg.current;
    s.cal = crearCalibracion();
    s.fx.reiniciar();
    s.fy.reiniciar();
    s.perm = crearPermanencia();
    s.leerHasta = 0;
    pintarRelleno(-1, 0);
    setLectura('calibrando');
  };

  const listoCamara = !camara || (camEstado === 'activo' && lectura === 'listo');
  const relojActivo = total > 0 && fase === 'juego' && !resultado && listoCamara;
  const tiempo = useCuentaRegresiva(SEGUNDOS_MIRADA, relojActivo, () => agotar(), i);
  fraccion.current = tiempo ?? 1;

  const siguiente = (vidasRestantes, espera = PAUSA_MS) => {
    setTimeout(() => {
      bloqueado.current = false;
      const s = seg.current;
      soltarPermanencia(s.perm, s.perm.indice); // la tarjeta que se mira no cuenta hasta salir de ella
      if (s.leerHasta) s.leerHasta = performance.now() + LECTURA_MS; // nueva pregunta: tiempo para leerla
      pintarRelleno(-1, 0);
      setResultado(null);
      setAviso(null);
      setChispa(null);
      if (vidasRestantes <= 0 || i + 1 >= total) setFase('fin');
      else setI(i + 1);
    }, espera);
  };

  const responder = (indice) => {
    if (bloqueado.current || fase !== 'juego' || !ronda || indice < 0 || indice >= ronda.opciones.length) return;
    bloqueado.current = true;
    const bien = indice === ronda.correcta;
    const extra = ronda.explicacion ? ` ${ronda.explicacion}` : '';
    setResultado({ indice, ok: bien });
    if (bien) {
      const nuevaRacha = racha + 1;
      const ganados = puntosAcierto({ base: 100, rapidez: fraccion.current, racha: nuevaRacha });
      sonar(nuevaRacha >= 3 ? 'racha' : 'correcto');
      vibrar([90, 60, 160]);
      setAciertos((a) => a + 1);
      setRacha(nuevaRacha);
      setMejorRacha((m) => Math.max(m, nuevaRacha));
      setPuntos((p) => p + ganados);
      setChispa({ id: Date.now(), indice, texto: `+${ganados}` });
      setAviso({ tipo: 'ok', texto: `¡Correcto! +${ganados}${extra}` });
      if (nuevaRacha % 3 === 0 || i + 1 >= total) setConfeti((c) => c + 1);
      siguiente(vidas, extra ? PAUSA_MS + 1200 : PAUSA_MS);
    } else {
      const v = vidas - 1;
      sonar('incorrecto');
      vibrar([100, 50, 100]);
      setVidas(v);
      setRacha(0);
      setAviso({ tipo: 'mal', texto: `No era esa. La correcta es «${ronda.opciones[ronda.correcta]}».${extra}` });
      siguiente(v, PAUSA_MS + 900);
    }
  };
  responderRef.current = responder;

  function agotar() {
    if (bloqueado.current || fase !== 'juego' || !ronda) return;
    bloqueado.current = true;
    const v = vidas - 1;
    sonar('incorrecto');
    setVidas(v);
    setRacha(0);
    setResultado({ indice: -1, ok: false });
    setAviso({ tipo: 'mal', texto: `¡Se acabó el tiempo! La correcta es «${ronda.opciones[ronda.correcta]}».` });
    siguiente(v, PAUSA_MS + 900);
  }

  // Teclado: 1–4 eligen la tarjeta (también con cámara, como ayuda).
  useEffect(() => {
    if (fase !== 'juego') return undefined;
    const tecla = (e) => {
      const n = Number(e.key);
      if (Number.isInteger(n) && n >= 1 && n <= 4) responderRef.current(n - 1);
    };
    window.addEventListener('keydown', tecla);
    return () => window.removeEventListener('keydown', tecla);
  }, [fase]);

  if (!total) return <p className="tarjeta text-center font-bold">Esta actividad no tiene preguntas con 2 a 4 respuestas.</p>;

  if (fase === 'fin')
    return (
      <FinJuego
        aciertos={aciertos}
        total={total}
        puntos={puntos}
        mensaje={vidas <= 0 ? '¡Se acabaron las vidas!' : `¡Muy bien!${mejorRacha > 1 ? ` Mejor racha: ${mejorRacha} seguidas.` : ''}`}
        onRepetir={onRepetir}
        onContinuar={() => onComplete({ aciertos, total, detalle: { puntos, mejorRacha, vidas, modo: camara ? 'camara' : 'toque' } })}
      />
    );

  const tarjeta = (texto, k) => {
    const l = lugares[k];
    const esCorrecta = ronda.correcta === k;
    const marcada = resultado && (resultado.indice === k || (!resultado.ok && esCorrecta));
    const tono = !marcada
      ? 'border-[#ffffffcc] bg-[#ffffffeb] text-[#083344]'
      : esCorrecta
        ? 'mi-salta border-emerald-500 bg-emerald-500 text-white'
        : 'mi-sacude border-rose-500 bg-rose-500 text-white';
    return (
      <button
        key={`${i}-${k}`}
        type="button"
        onClick={() => responder(k)}
        disabled={Boolean(resultado)}
        aria-label={`Respuesta ${k + 1}: ${texto}`}
        style={{ left: `${l.x * 100}%`, top: `${l.y * 100}%`, width: `${l.w * 100}%`, height: `${l.h * 100}%` }}
        className={`mi-entra absolute z-10 flex items-center justify-center overflow-hidden rounded-[3cqw] border-4 p-[1.5cqw] text-center leading-tight font-black shadow-xl transition-colors ${tono}`}
      >
        <span
          ref={(n) => {
            relleno.current[k] = n;
          }}
          aria-hidden="true"
          className="absolute inset-0 origin-bottom bg-[#22d3ee80]"
          style={{ transform: 'scaleY(0)' }}
        />
        <span aria-hidden="true" className="absolute top-[1cqw] left-[1.5cqw] text-[clamp(.7rem,2.6cqw,1.2rem)] opacity-60">
          {k + 1}
        </span>
        <span className="relative text-[clamp(.95rem,4.6cqw,2.6rem)] break-words">{texto}</span>
        {chispa?.indice === k && <Chispas key={chispa.id} x="50%" y="40%" color={COLOR} texto={chispa.texto} />}
      </button>
    );
  };

  const mensaje =
    aviso?.texto ||
    (!camara
      ? 'Toca la respuesta correcta (o usa las teclas 1 a 4).'
      : camEstado === 'activo'
        ? MENSAJES[lectura] || MENSAJES.cargando
        : camEstado === 'error'
          ? 'La cámara no está disponible: reintenta o juega tocando.'
          : MENSAJES.cargando);

  const calibrando = camara && camEstado === 'activo' && lectura !== 'listo';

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
        {camara && camEstado === 'activo' && (
          <button type="button" onClick={recentrar} className="chip bg-cyan-100 text-cyan-800">
            <Crosshair className="size-4" aria-hidden="true" /> Volver a centrar
          </button>
        )}
        <BotonCambiarModo onConfirmar={volver} />
      </div>

      <div key={`p${i}`} className="mi-entra mb-3 flex items-center gap-2 rounded-2xl bg-cyan-50 p-3">
        <BotonEscuchar texto={ronda.pregunta} etiqueta="Escuchar la pregunta" />
        <h2 className="flex-1 text-center text-2xl leading-snug font-black text-cyan-950 sm:text-3xl">{ronda.pregunta}</h2>
      </div>

      {/* Misma estructura que los demás juegos con cámara: index.css le da todo el alto libre, siempre 4:3. */}
      <div className="esc-camara">
        <div className="esc-area">
          <div className="escenario esc-llena relative aspect-[4/3] overflow-hidden rounded-3xl bg-gradient-to-b from-[#155e75] to-[#083344] [container-type:size] [--ratio:1.333]">
            {camara && <video ref={videoRef} playsInline muted className="absolute inset-0 size-full -scale-x-100 object-cover opacity-85" aria-hidden="true" />}

            {ronda.opciones.map((texto, k) => tarjeta(texto, k))}

            {/* Estrella del centro: se mira para calibrar; después queda tenue como referencia. */}
            {camara && camEstado === 'activo' && (
              <div
                ref={estrella}
                aria-hidden="true"
                className={`pointer-events-none absolute top-1/2 left-1/2 z-20 flex size-[12cqw] -translate-x-1/2 -translate-y-1/2 items-center justify-center rounded-full transition-opacity ${calibrando ? 'opacity-100' : 'opacity-25'}`}
                style={{ background: 'conic-gradient(#facc15 var(--avance, 0deg), #ffffff40 0)', '--avance': '0deg' }}
              >
                <span className={`flex size-[9cqw] items-center justify-center rounded-full bg-[#083344] text-[5cqw] ${calibrando ? 'animate-pulse' : ''}`}>⭐</span>
              </div>
            )}

            {/* Punto que sigue la mirada */}
            {camara && camEstado === 'activo' && (
              <div
                ref={cursor}
                aria-hidden="true"
                className="pointer-events-none absolute z-30 size-[5cqw] -translate-x-1/2 -translate-y-1/2 rounded-full border-[0.8cqw] border-[#ffffff] bg-[#22d3ee] opacity-0 shadow-[0_0_3cqw_#22d3ee]"
                style={{ left: '50%', top: '50%' }}
              />
            )}

            {camara && camEstado !== 'activo' && (
              <div className="absolute inset-0 z-40 flex items-center justify-center bg-[#083344cc] p-4 text-center text-white">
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
                    <Eye className="mx-auto mb-2 size-10 animate-pulse" aria-hidden="true" />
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
        @keyframes mi-entra { from { opacity: 0; transform: scale(.94) } to { opacity: 1; transform: none } }
        .mi-entra { animation: mi-entra .35s ease-out both }
        @keyframes mi-sacude { 0%,100% { translate: 0 } 20% { translate: -8px } 45% { translate: 7px } 70% { translate: -4px } }
        .mi-sacude { animation: mi-sacude .45s ease-in-out }
        @keyframes mi-salta { 0% { scale: 1 } 40% { scale: 1.1 } 100% { scale: 1 } }
        .mi-salta { animation: mi-salta .45s cubic-bezier(.34,1.56,.64,1) }
        @media (prefers-reduced-motion: reduce) { .mi-entra, .mi-sacude, .mi-salta { animation: none } }
      `}</style>
    </div>
  );
}

export default function EligeMirada({ actividad, onComplete }) {
  const [partida, setPartida] = useState(0);
  return (
    <ModoCamara
      actividad={actividad}
      etiqueta="Elige con la mirada"
      instruccion={actividad.instruccion || 'Mira la respuesta correcta y sostén la mirada un momento.'}
      icono={Eye}
      color={COLOR}
      reglas={[`${VIDAS_MIRADA} vidas`, 'Sostén la mirada', 'Rapidez = más puntos']}
      sinTarjeta
      precargar={precargarRostro}
    >
      {(p) => <Juego key={partida} actividad={actividad} onComplete={onComplete} onRepetir={() => setPartida((n) => n + 1)} {...p} />}
    </ModoCamara>
  );
}
