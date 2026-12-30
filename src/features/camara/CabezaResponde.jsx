import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { puntoEnPantalla } from './coordenadas.js';
import { ArrowLeft, ArrowRight, Check, LoaderCircle, ScanFace, X } from 'lucide-react';
import { sonar, vibrar } from '../../ui/sonido.js';
import { FinJuego } from '../games/comun.jsx';
import { CintaPregunta } from '../games/Estandar.jsx';
import ErrorCamara from './ErrorCamara.jsx';
import ModoRostro, { ESTILOS_ESCENA, Estado, MarcadorEscena, OvaloRostro, RelojEscena, pintarOvalo } from './RostroComun.jsx';
import { precargarCara, useCara } from './useCara.js';
import { animoPorSeguidas, seguidasTras } from '../../dominio/comun/animo.js';
import { enModoEvaluacion } from '../../dominio/comun/modoEvaluacion.js';
import { SEGUNDOS_CABEZA, crearLectorGiro, giroDe, leerGiro, pedirCentro, rondasCabeza } from '../../dominio/juegos/cabezaLogica.js';
import { vidasJuego } from '../../dominio/lecciones/arcadeLogica.js';

// Apunta con la nariz
// Dos respuestas, una a cada lado de la cámara. El estudiante gira la cabeza (la cámara sigue la nariz)
// hacia la correcta y la sostiene un momento; después vuelve a mirar al frente para la siguiente.
// Sin cámara: toca la respuesta (o usa las flechas ← →).
//
// { tipo: "camara-cabeza", titulo, instruccion?, rondas: [{ pregunta, opciones: [2..4], correcta, explicacion? }] }
// Con 3 o 4 opciones, cada ronda muestra la correcta y una incorrecta al azar. 3 vidas. El resultado es solo aciertos / total.
//
// Diseño: la escena ocupa toda la pantalla (sin cabecera de texto): marcador mínimo arriba, pregunta, dos respuestas a los
// lados y una franja de estado de alto fijo. Con cámara, el video llena la escena y un óvalo punteado encuadra la cara:
// un anillo se llena (~1 s) mientras se mira al frente; sin cara, el óvalo parpadea y el puntero se atenúa. La instrucción
// vive en la franja «Cómo se responde» de la plataforma.

const COLOR = '#1d4ed8'; // azul vivo (-700: texto blanco con contraste ≥ 4,5:1)
const PAUSA_MS = 1500;
const MENSAJES = {
  cargando: 'Preparando la cámara…',
  sinCara: 'No te veo. Ponte frente a la cámara.',
  calibrando: '',
  alCentro: 'Vuelve a mirar al frente.',
  listo: 'Gira la cabeza hacia la respuesta y sostenla.',
};
const ESTADO_OVALO = { sinCara: 'sin', calibrando: 'calibra', alCentro: 'centro', listo: 'ok' };
// Tamaño del texto de la respuesta según su largo (múltiplo de la unidad de la escena).
const tamanoTexto = (t) => (t.length <= 6 ? 7 : t.length <= 10 ? 5.6 : t.length <= 16 ? 4.4 : t.length <= 30 ? 3.6 : 3);

function Juego({ actividad, camara, pasarATocar, volver, onComplete, onRepetir }) {
  const maxVidas = vidasJuego(actividad, 3);
  const evaluacion = enModoEvaluacion();
  const rondas = useMemo(() => rondasCabeza(actividad), [actividad]);
  const total = rondas.length;
  const [fase, setFase] = useState('juego'); // juego | fin
  const [i, setI] = useState(0);
  const [vidas, setVidas] = useState(maxVidas);
  const [aciertos, setAciertos] = useState(0);
  const [resultado, setResultado] = useState(null); // { lado, ok } mientras se muestra la respuesta
  const [aviso, setAviso] = useState(null); // { tipo: 'ok' | 'mal', texto }
  const [lectura, setLectura] = useState('cargando'); // clave de MENSAJES (solo cambia cuando cambia el estado)
  const bloqueado = useRef(false);
  const seguidas = useRef(0); // aciertos seguidos (interno: solo decide cuándo mostrar una frase de ánimo)
  const lector = useRef(crearLectorGiro());
  const puntero = useRef(null);
  const rayo = useRef(null);
  const estela = useRef(null);
  const relleno = useRef({ izq: null, der: null });
  const escena = useRef(null);
  const ovalo = useRef(null);
  const anillo = useRef(null);
  const temporizadores = useRef([]);
  useEffect(() => () => temporizadores.current.forEach(clearTimeout), []);
  const ronda = rondas[i];

  // Fluidez: cada lectura de la cámara mueve el puntero y el relleno directo en el DOM (sin re-render).
  const responderRef = useRef(() => {});
  const alCara = useCallback((puntosCara, t) => {
    const r = leerGiro(lector.current, giroDe(puntosCara), t);
    // Puntero sobre la nariz (video espejado: x = 1 − x) con un rayo hacia el lado al que apunta.
    const nariz = puntosCara?.[2];
    if (puntero.current) {
      // Sin cara el puntero se atenúa donde estaba (y no se ve mientras no haya detectado ninguna).
      puntero.current.style.opacity = nariz ? '1' : puntero.current.dataset.visto ? '.25' : '0';
      if (nariz) {
        puntero.current.dataset.visto = '1';
        // Video espejado y recortado (object-cover): se convierte a la posición real en pantalla.
        const p = puntoEnPantalla(escena.current?.querySelector('video'), nariz.x, nariz.y);
        puntero.current.style.transform = `translate3d(${p.x * escena.current.clientWidth}px, ${p.y * escena.current.clientHeight}px, 0)`;
        if (estela.current) {
          estela.current.style.opacity = '.7';
          estela.current.style.transform = puntero.current.style.transform;
        }
      }
    }
    if (rayo.current) {
      rayo.current.style.width = `calc(${Math.abs(r.posicion) * 22} * var(--u))`;
      rayo.current.style.transform = r.posicion > 0 ? 'translateX(-100%)' : 'none';
      rayo.current.style.background = r.lado ? '#ffffff' : '#ffffff99';
    }
    for (const lado of ['izq', 'der']) {
      const el = relleno.current[lado];
      if (el) el.style.transform = `scaleY(${r.lado === lado ? r.progreso : 0})`;
    }
    pintarOvalo(ovalo.current, anillo.current, ESTADO_OVALO[r.estado], r.progreso);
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

  const siguiente = (vidasRestantes, espera = PAUSA_MS) => {
    temporizadores.current.push(setTimeout(() => {
      bloqueado.current = false;
      pedirCentro(lector.current);
      setResultado(null);
      setAviso(null);
      if (vidasRestantes <= 0 || i + 1 >= total) setFase('fin');
      else setI(i + 1);
    }, espera));
  };

  const responder = (lado) => {
    if (bloqueado.current || fase !== 'juego' || !ronda) return;
    bloqueado.current = true;
    const bien = lado === ronda.correcta;
    const correcta = ronda.correcta === 'izq' ? ronda.izquierda : ronda.derecha;
    const extra = ronda.explicacion ? ` ${ronda.explicacion}` : '';
    setResultado({ lado, ok: bien });
    seguidas.current = seguidasTras(seguidas.current, bien);
    if (bien) {
      sonar('correcto');
      vibrar([90, 60, 160]);
      setAciertos((a) => a + 1);
      setAviso({ tipo: 'ok', texto: `${animoPorSeguidas(seguidas.current) || '¡Correcto!'}${extra}` });
      siguiente(vidas, extra ? PAUSA_MS + 1200 : PAUSA_MS);
    } else {
      const v = vidas - 1;
      sonar('incorrecto');
      vibrar([100, 50, 100]);
      setVidas(v);
      setAviso({ tipo: 'mal', texto: `No era esa. La correcta es «${correcta}».${extra}` });
      siguiente(v, PAUSA_MS + 900);
    }
  };
  responderRef.current = responder;

  function agotar() {
    if (bloqueado.current || fase !== 'juego' || !ronda) return;
    bloqueado.current = true;
    seguidas.current = 0;
    const v = vidas - 1;
    const correcta = ronda.correcta === 'izq' ? ronda.izquierda : ronda.derecha;
    sonar('incorrecto');
    setVidas(v);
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
        mensaje={vidas <= 0 ? '¡Se acabaron las vidas!' : '¡Muy bien!'}
        onRepetir={onRepetir}
        onContinuar={() => onComplete({ aciertos, total, detalle: { vidas, modo: camara ? 'camara' : 'toque' } })}
      />
    );

  const tarjeta = (lado) => {
    const texto = lado === 'izq' ? ronda.izquierda : ronda.derecha;
    const esCorrecta = ronda.correcta === lado;
    const marcada = resultado && (resultado.lado === lado || (!resultado.ok && esCorrecta));
    const estado = !marcada ? '' : esCorrecta ? 'rs-ok' : 'rs-mal';
    const Marca = estado === 'rs-ok' ? Check : estado === 'rs-mal' ? X : lado === 'izq' ? ArrowLeft : ArrowRight;
    return (
      <button
        type="button"
        onClick={() => responder(lado)}
        disabled={Boolean(resultado)}
        aria-label={`Respuesta de la ${lado === 'izq' ? 'izquierda' : 'derecha'}: ${texto}`}
        className={`rs-lado rs-${lado} ${estado}`}
      >
        <span
          ref={(n) => {
            relleno.current[lado] = n;
          }}
          aria-hidden="true"
          className="rs-relleno"
          style={{ transform: 'scaleY(0)' }}
        />
        <span className="rs-flecha" aria-hidden="true">
          <Marca className="size-full" strokeWidth={3} />
        </span>
        <span className="rs-texto" style={{ '--k': tamanoTexto(texto) }}>
          {texto}
        </span>
      </button>
    );
  };

  const textoCamara = camEstado === 'activo' ? (lectura === 'listo' && evaluacion ? '' : MENSAJES[lectura]) : '';
  const textoBase = !camara ? (evaluacion ? '' : 'Toca la respuesta correcta (o usa las flechas ← →).') : textoCamara;
  const texto = aviso?.texto || textoBase;
  const tipo = aviso?.tipo || (texto ? 'info' : null);

  return (
    <div className="tarjeta rs-carta overflow-hidden" style={{ '--std-color': COLOR, '--rs-fondo': '#dbeafe' }}>
      <h2 className="sr-only">{actividad.titulo || 'Apunta con la nariz'}</h2>

      {/* La escena es lo único que se ve: index.css le da todo el alto libre. */}
      <div className="esc-camara">
        <div className="esc-area">
          <div ref={escena} className={`escenario rs-escena ${camara ? '' : 'rs-toque'}`}>
            {camara && (
              <>
                <video ref={videoRef} playsInline muted className="rs-video" aria-hidden="true" />
                <div className="rs-velo" aria-hidden="true" />
              </>
            )}
            <RelojEscena segundos={SEGUNDOS_CABEZA} activo={relojActivo} reinicio={i} onFin={agotar} />

            <div className="rs-dentro">
              <div className="rs-top">
                <MarcadorEscena hechas={i} total={total} vidas={vidas} maxVidas={maxVidas} etiquetaProgreso={`Pregunta ${i + 1} de ${total}`} volver={volver} sobreVideo={camara && camEstado === 'activo'} />
                <CintaPregunta key={`p${i}`} texto={ronda.pregunta} className="rs-preg" />
              </div>

              <div className="rs-campo">
                {camara && camEstado === 'activo' && <OvaloRostro cajaRef={ovalo} anilloRef={anillo} />}
                <div className="rs-lados">
                  {tarjeta('izq')}
                  {tarjeta('der')}
                </div>
              </div>

              <Estado tipo={tipo} texto={texto} />
            </div>

            {camara && camEstado === 'activo' && <div ref={estela} className="rs-estela" aria-hidden="true" />}
            {camara && camEstado === 'activo' && (
              <div ref={puntero} className="rs-nariz" aria-hidden="true">
                <span ref={rayo} className="rs-rayo" />
                <span className="rs-punto" />
              </div>
            )}

            {camara && camEstado === 'error' && <ErrorCamara enEscena error={error} onReintentar={() => iniciar()} onTocar={pasarATocar} />}
            {camara && camEstado === 'cargando' && (
              <div className="rs-cubre" role="status">
                <p className="flex flex-col items-center gap-2 font-bold">
                  <LoaderCircle className="size-10 animate-girar" aria-hidden="true" />
                  Preparando la cámara…
                </p>
              </div>
            )}
          </div>
        </div>
      </div>

      <style>{ESTILOS_ESCENA}</style>
    </div>
  );
}

export default function CabezaResponde({ actividad, onComplete }) {
  const maxVidas = vidasJuego(actividad, 3); // configurable desde la plataforma (actividad.vidas)
  const [partida, setPartida] = useState(0);
  return (
    <ModoRostro
      actividad={actividad}
      etiqueta="Apunta con la nariz"
      instruccion={actividad.instruccion || 'Elige la respuesta correcta: con la cámara, gira la cabeza hacia ella y sostenla un momento.'}
      icono={ScanFace}
      color={COLOR}
      reglas={[`${maxVidas} vidas`, 'Cámara: gira la cabeza y sostén', 'Tocando: toca la respuesta o usa ← →']}
      precargar={precargarCara}
    >
      {(p) => <Juego key={partida} actividad={actividad} onComplete={onComplete} onRepetir={() => setPartida((n) => n + 1)} {...p} />}
    </ModoRostro>
  );
}
