import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { puntoEnPantalla } from './coordenadas.js';
import { Camera, Flame, Hand, RotateCcw, ScanFace } from 'lucide-react';
import Boton from '../../ui/componentes/Boton.jsx';
import { BotonEscuchar } from '../../ui/componentes/Comunes.jsx';
import Confetti from '../../ui/componentes/Confetti.jsx';
import { sonar, vibrar } from '../../ui/sonido.js';
import { Chispas, FinJuego, Marcador, useCuentaRegresiva } from '../games/comun.jsx';
import ModoCamara, { BotonCambiarModo } from './Escenario.jsx';
import { precargarCara, useCara } from './useCara.js';
import { puntosAcierto } from '../../dominio/camara/puntuacion.js';
import { SEGUNDOS_CABEZA, VIDAS_CABEZA, crearLectorGiro, giroDe, leerGiro, pedirCentro, rondasCabeza } from '../../dominio/juegos/cabezaLogica.js';

// Apunta con la nariz
// Dos respuestas, una a cada lado de la cámara. El estudiante gira la cabeza (la cámara sigue la nariz)
// hacia la correcta y la sostiene un momento; después vuelve a mirar al frente para la siguiente.
// Sin cámara: toca la respuesta (o usa las flechas ← →).
//
// { tipo: "camara-cabeza", titulo, instruccion?, rondas: [{ pregunta, opciones: [2..4], correcta, explicacion? }] }
// Con 3 o 4 opciones, cada ronda muestra la correcta y una incorrecta al azar. 3 vidas; rapidez y racha dan más puntos.

const COLOR = '#7c3aed';
const PAUSA_MS = 1500;
const MENSAJES = {
  cargando: 'Preparando la cámara…',
  sinCara: 'No veo tu cara: ponte frente a la cámara, con buena luz.',
  calibrando: 'Mira al frente un momento…',
  alCentro: 'Vuelve a mirar al frente.',
  listo: 'Apunta con la nariz a la respuesta correcta y sostenla.',
};

function Juego({ actividad, camara, pasarATocar, volver, onComplete, onRepetir }) {
  const rondas = useMemo(() => rondasCabeza(actividad), [actividad]);
  const total = rondas.length;
  const [fase, setFase] = useState('juego'); // juego | fin
  const [i, setI] = useState(0);
  const [vidas, setVidas] = useState(VIDAS_CABEZA);
  const [puntos, setPuntos] = useState(0);
  const [aciertos, setAciertos] = useState(0);
  const [racha, setRacha] = useState(0);
  const [mejorRacha, setMejorRacha] = useState(0);
  const [resultado, setResultado] = useState(null); // { lado, ok } mientras se muestra la respuesta
  const [aviso, setAviso] = useState(null); // { tipo: 'ok' | 'mal', texto }
  const [lectura, setLectura] = useState('cargando'); // clave de MENSAJES (solo cambia cuando cambia el estado)
  const [chispa, setChispa] = useState(null);
  const [confeti, setConfeti] = useState(0);
  const bloqueado = useRef(false);
  const fraccion = useRef(1);
  const lector = useRef(crearLectorGiro());
  const indicador = useRef(null);
  const puntero = useRef(null);
  const rayo = useRef(null);
  const relleno = useRef({ izq: null, der: null });
  const ronda = rondas[i];

  // Fluidez: cada lectura de la cámara mueve el indicador y el relleno directo en el DOM (sin re-render).
  const responderRef = useRef(() => {});
  const alCara = useCallback((puntosCara, t) => {
    const r = leerGiro(lector.current, giroDe(puntosCara), t);
    if (indicador.current) {
      indicador.current.style.transform = `translateX(${-r.posicion * 17.5}cqw)`;
      indicador.current.style.opacity = r.estado === 'sinCara' ? '0.35' : '1';
    }
    // Puntero sobre la nariz (video espejado: x = 1 − x) con un rayo hacia el lado al que apunta.
    const nariz = puntosCara?.[2];
    if (puntero.current) {
      puntero.current.style.opacity = nariz ? '1' : '0';
      if (nariz) {
        // Video espejado y recortado (object-cover): se convierte a la posición real en pantalla.
        const p = puntoEnPantalla(puntero.current.parentElement?.querySelector('video'), nariz.x, nariz.y);
        puntero.current.style.left = `${p.x * 100}%`;
        puntero.current.style.top = `${p.y * 100}%`;
      }
    }
    if (rayo.current) {
      const largo = Math.abs(r.posicion) * 22;
      rayo.current.style.width = `${largo}cqw`;
      rayo.current.style.transform = r.posicion > 0 ? 'translateX(-100%)' : 'none';
      rayo.current.style.background = r.lado ? '#facc15' : '#ffffffb3';
    }
    for (const lado of ['izq', 'der']) {
      const el = relleno.current[lado];
      if (el) el.style.transform = `scaleY(${r.lado === lado ? r.progreso : 0})`;
    }
    setLectura(r.estado);
    if (r.elegido) responderRef.current(r.elegido);
  }, []);
  const { videoRef, estado: camEstado, error, iniciar, detener } = useCara(alCara);

  useEffect(() => {
    if (!camara) return undefined;
    iniciar();
    return detener;
  }, [camara, iniciar, detener]);

  const relojActivo = total > 0 && fase === 'juego' && !resultado && (!camara || camEstado === 'activo');
  const tiempo = useCuentaRegresiva(SEGUNDOS_CABEZA, relojActivo, () => agotar(), i);
  fraccion.current = tiempo ?? 1;

  const siguiente = (vidasRestantes, espera = PAUSA_MS) => {
    setTimeout(() => {
      bloqueado.current = false;
      pedirCentro(lector.current);
      setResultado(null);
      setAviso(null);
      setChispa(null);
      if (vidasRestantes <= 0 || i + 1 >= total) setFase('fin');
      else setI(i + 1);
    }, espera);
  };

  const responder = (lado) => {
    if (bloqueado.current || fase !== 'juego' || !ronda) return;
    bloqueado.current = true;
    const bien = lado === ronda.correcta;
    const correcta = ronda.correcta === 'izq' ? ronda.izquierda : ronda.derecha;
    const extra = ronda.explicacion ? ` ${ronda.explicacion}` : '';
    setResultado({ lado, ok: bien });
    if (bien) {
      const nuevaRacha = racha + 1;
      const ganados = puntosAcierto({ base: 100, rapidez: fraccion.current, racha: nuevaRacha });
      sonar(nuevaRacha >= 3 ? 'racha' : 'correcto');
      vibrar([90, 60, 160]);
      setAciertos((a) => a + 1);
      setRacha(nuevaRacha);
      setMejorRacha((m) => Math.max(m, nuevaRacha));
      setPuntos((p) => p + ganados);
      setChispa({ id: Date.now(), lado, texto: '¡Bien!' });
      setAviso({ tipo: 'ok', texto: `¡Correcto!${extra}` });
      if (nuevaRacha % 3 === 0 || i + 1 >= total) setConfeti((c) => c + 1);
      siguiente(vidas, extra ? PAUSA_MS + 1200 : PAUSA_MS);
    } else {
      const v = vidas - 1;
      sonar('incorrecto');
      vibrar([100, 50, 100]);
      setVidas(v);
      setRacha(0);
      setAviso({ tipo: 'mal', texto: `No era esa. La correcta es «${correcta}».${extra}` });
      siguiente(v, PAUSA_MS + 900);
    }
  };
  responderRef.current = responder;

  function agotar() {
    if (bloqueado.current || fase !== 'juego' || !ronda) return;
    bloqueado.current = true;
    const v = vidas - 1;
    const correcta = ronda.correcta === 'izq' ? ronda.izquierda : ronda.derecha;
    sonar('incorrecto');
    setVidas(v);
    setRacha(0);
    setResultado({ lado: null, ok: false });
    setAviso({ tipo: 'mal', texto: `¡Se acabó el tiempo! La correcta es «${correcta}».` });
    siguiente(v, PAUSA_MS + 900);
  }

  // Teclado: ← y → eligen (en los dos modos; con cámara sirve de ayuda para quien no puede girar).
  useEffect(() => {
    if (fase !== 'juego') return undefined;
    const tecla = (e) => {
      if (e.key === 'ArrowLeft') responderRef.current('izq');
      else if (e.key === 'ArrowRight') responderRef.current('der');
    };
    window.addEventListener('keydown', tecla);
    return () => window.removeEventListener('keydown', tecla);
  }, [fase]);

  if (!total) return <p className="tarjeta text-center font-bold">Esta actividad no tiene preguntas con dos respuestas.</p>;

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

  const tarjeta = (lado) => {
    const texto = lado === 'izq' ? ronda.izquierda : ronda.derecha;
    const esCorrecta = ronda.correcta === lado;
    const marcada = resultado && (resultado.lado === lado || (!resultado.ok && esCorrecta));
    const tono = !marcada
      ? `cb-op cb-${lado} border-[#ffffffcc] bg-[#ffffffeb] text-[#1e1b4b]`
      : esCorrecta
        ? 'cb-salta border-emerald-500 bg-emerald-500 text-white'
        : 'cb-sacude border-rose-500 bg-rose-500 text-white';
    return (
      <button
        type="button"
        onClick={() => responder(lado)}
        disabled={Boolean(resultado)}
        aria-label={`Respuesta de la ${lado === 'izq' ? 'izquierda' : 'derecha'}: ${texto}`}
        className={`relative z-10 flex min-h-[38cqw] w-[36cqw] items-center justify-center overflow-hidden rounded-[4cqw] border-4 p-[2cqw] text-center leading-tight font-black shadow-xl transition ${tono}`}
      >
        <span
          ref={(n) => {
            relleno.current[lado] = n;
          }}
          aria-hidden="true"
          className="absolute inset-0 origin-bottom bg-[#a78bfa80]"
          style={{ transform: 'scaleY(0)' }}
        />
        <span className="relative text-[clamp(1rem,5.5cqw,3rem)] break-words">{texto}</span>
        {chispa?.lado === lado && <Chispas key={chispa.id} x="50%" y="40%" color={COLOR} texto={chispa.texto} />}
      </button>
    );
  };

  const mensaje =
    aviso?.texto ||
    (!camara
      ? 'Toca la respuesta correcta (o usa las flechas ← →).'
      : camEstado === 'activo'
        ? MENSAJES[lectura]
        : camEstado === 'error'
          ? 'La cámara no está disponible: reintenta o juega tocando.'
          : MENSAJES.cargando);

  return (
    <div className="tarjeta cb-tema overflow-hidden">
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

      <div key={`p${i}`} className="cb-entra cb-preg mb-3 flex items-center gap-2 rounded-2xl bg-violet-50 p-3">
        <BotonEscuchar texto={ronda.pregunta} etiqueta="Escuchar la pregunta" />
        <h2 className="flex-1 text-center text-2xl leading-snug font-black text-violet-950 sm:text-3xl">{ronda.pregunta}</h2>
      </div>

      {/* Misma estructura que los demás juegos con cámara: index.css le da todo el alto libre, siempre 4:3. */}
      <div className="esc-camara">
        <div className="esc-area">
      <div className="escenario esc-llena relative aspect-[4/3] overflow-hidden rounded-3xl bg-gradient-to-b from-[#4c1d95] to-[#1e1b4b] [container-type:size] [--ratio:1.333]">
        {camara && (
          <video ref={videoRef} playsInline muted className="absolute inset-0 size-full -scale-x-100 object-cover opacity-90" aria-hidden="true" />
        )}
        <div className="absolute inset-0 flex items-center justify-between px-[3cqw]">
          {tarjeta('izq')}
          {tarjeta('der')}
        </div>

        {camara && camEstado === 'activo' && (
          <div ref={puntero} className="pointer-events-none absolute z-20 size-0 opacity-0" aria-hidden="true">
            <span ref={rayo} className="absolute top-[-0.6cqw] left-0 h-[1.2cqw] rounded-full" />
            <span className="absolute top-[-2cqw] left-[-2cqw] size-[4cqw] rounded-full border-[0.8cqw] border-[#ffffff] bg-[#facc15] shadow-[0_0_2cqw_#facc15]" />
          </div>
        )}

        {camara && camEstado === 'activo' && (
          <div className="pointer-events-none absolute inset-x-[30%] bottom-[4cqw] z-20" aria-hidden="true">
            <div className="relative h-[6cqw] rounded-full bg-[#ffffff59] ring-2 ring-[#ffffffb3]">
              <span className="absolute top-0 left-1/2 h-full w-0.5 -translate-x-1/2 bg-[#ffffffcc]" />
              <div ref={indicador} className="absolute inset-y-0 left-[calc(50%-3cqw)] w-[6cqw] transition-transform duration-75 will-change-transform">
                <span className="flex size-full items-center justify-center rounded-full bg-[#ffffff] text-[3.8cqw] shadow">🙂</span>
              </div>
            </div>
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
                <ScanFace className="mx-auto mb-2 size-10 animate-pulse" aria-hidden="true" />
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
        @keyframes cb-entra { from { opacity: 0; transform: translateY(-8px) scale(.97) } to { opacity: 1; transform: none } }
        .cb-entra { animation: cb-entra .35s ease-out both }
        @keyframes cb-sacude { 0%,100% { transform: translateX(0) } 20% { transform: translateX(-8px) } 45% { transform: translateX(7px) } 70% { transform: translateX(-4px) } }
        .cb-sacude { animation: cb-sacude .45s ease-in-out }
        @keyframes cb-salta { 0% { transform: scale(1) } 40% { transform: scale(1.12) } 100% { transform: scale(1) } }
        .cb-salta { animation: cb-salta .45s cubic-bezier(.34,1.56,.64,1) }
        @media (prefers-reduced-motion: reduce) { .cb-entra, .cb-sacude, .cb-salta { animation: none } }
        /* Tema infantil: degradado suave, consigna en cinta fuerte, escena con borde de 4 px y sombra sólida, respuestas de color que se hunden. */
        .tarjeta.cb-tema { background: linear-gradient(160deg, #dcfce7 0%, #f0fdf4 55%, #fef9c3 100%); border: 2px solid #bbf7d0; }
        :root.oscuro .tarjeta.cb-tema { background: linear-gradient(160deg, #13241a 0%, #18202a 60%, #2a2418 100%); border-color: #166534; }
        .vista-completa .ajuste-caja > .modo-juego > .tarjeta.cb-tema { background: linear-gradient(160deg, #dcfce7 0%, #f0fdf4 55%, #fef9c3 100%) !important; border: 2px solid #bbf7d0 !important; }
        :root.oscuro .vista-completa .ajuste-caja > .modo-juego > .tarjeta.cb-tema { background: linear-gradient(160deg, #13241a 0%, #18202a 60%, #2a2418 100%) !important; border-color: #166534 !important; }
        .cb-tema .escenario { border: 2px solid #22c55e; box-shadow: 0 11px 24px -9px #15803d; }
        :root.oscuro .cb-tema .escenario { border-color: #15803d; box-shadow: 0 11px 24px -9px #14532d; }
        .cb-tema .cb-op { --k: #ec4899; border-color: var(--k); background: color-mix(in srgb, var(--k) 16%, #ffffff); color: color-mix(in srgb, var(--k) 55%, #0f172a); box-shadow: 0 10px 22px -8px color-mix(in srgb, var(--k) 75%, #000); }
        .cb-tema .cb-op:not(:disabled):active { transform: translateY(5px); box-shadow: none; }
        @media (max-width: 640px) { .tarjeta.cb-tema { padding: .5rem; border-width: 2px; } .cb-tema .escenario { border-width: 2px; box-shadow: 0 9px 20px -7px #15803d; } }
        .cb-tema .cb-preg { background: #16a34a; box-shadow: 0 8px 18px -6px #166534; }
        .cb-tema .cb-preg h2 { color: #fff; }
        .cb-tema .cb-preg button { background: #fff; color: #16a34a; }
        .cb-tema .cb-op.cb-der { --k: #0ea5e9; }
        .cb-tema .escenario { background: linear-gradient(180deg, #15803d, #052e16); }
        .cb-tema .chip.bg-orange-100 { background: #fff; color: #3730a3; border: 2px solid #c7d2fe; }
      `}</style>
    </div>
  );
}

export default function CabezaResponde({ actividad, onComplete }) {
  const [partida, setPartida] = useState(0);
  return (
    <ModoCamara
      actividad={actividad}
      etiqueta="Apunta con la nariz"
      instruccion={actividad.instruccion || 'Apunta con la nariz a la respuesta correcta y sostenla un momento.'}
      icono={ScanFace}
      color={COLOR}
      reglas={[`${VIDAS_CABEZA} vidas`, '← o → con la nariz', 'Rapidez = más puntos']}
      sinTarjeta
      precargar={precargarCara}
    >
      {(p) => <Juego key={partida} actividad={actividad} onComplete={onComplete} onRepetir={() => setPartida((n) => n + 1)} {...p} />}
    </ModoCamara>
  );
}
