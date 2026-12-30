import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { puntoEnPantalla } from './coordenadas.js';
import { ArrowLeftRight, ArrowUpDown, Check, LoaderCircle, ScanFace, ThumbsDown, ThumbsUp, X } from 'lucide-react';
import { sonar, vibrar } from '../../ui/sonido.js';
import { FinJuego } from '../games/comun.jsx';
import { CintaPregunta } from '../games/Estandar.jsx';
import ErrorCamara from './ErrorCamara.jsx';
import ModoRostro, { ESTILOS_ESCENA, Estado, MarcadorEscena, OvaloRostro, RelojEscena, pintarOvalo } from './RostroComun.jsx';
import { precargarCara, useCara } from './useCara.js';
import { animoPorSeguidas, seguidasTras } from '../../dominio/comun/animo.js';
import { enModoEvaluacion, revelarCorrecta } from '../../dominio/comun/modoEvaluacion.js';
import { CALIBRAR_MS, SEGUNDOS_SINO, afirmacionesSino, cabeceoDe, crearLectorGesto, giroDe, leerGesto, pedirQuieto } from '../../dominio/juegos/sinoLogica.js';
import { vidasJuego } from '../../dominio/lecciones/arcadeLogica.js';

// Sí o no con la cabeza
// Aparece una afirmación. Si es verdadera, el estudiante asiente (sí); si es falsa, niega (no).
// Los dos botones se llenan con el movimiento y dos puntos cuentan los cabeceos. Sin cámara: botones (o teclas S / N o ← / →).
//
// { tipo: "camara-sino", titulo, instruccion?, afirmaciones: [{ texto, verdadero, explicacion? }] }
// 3 vidas. El resultado es solo aciertos / total.
//
// Diseño: la escena ocupa toda la pantalla (sin cabecera de texto): marcador mínimo y afirmación arriba, «Sí» (verde) y
// «No» (rojo) a los lados, el video con el óvalo de la cara al centro y una franja de estado de alto fijo. Al empezar,
// un anillo se llena (~1 s) mientras se mira al frente; sin cara el óvalo parpadea y el puntero se atenúa. La instrucción
// vive en la franja «Cómo se responde» de la plataforma.

const COLOR = '#0f766e'; // verde azulado vivo (-700: texto blanco con contraste ≥ 4,5:1)
const PAUSA_MS = 1500;
const MENSAJES = {
  cargando: 'Preparando la cámara…',
  sinCara: 'No te veo. Ponte frente a la cámara.',
  quieto: '',
  listo: 'Asiente si es verdad, niega si es falso.',
};
const ESTADO_OVALO = { sinCara: 'sin', quieto: 'calibra', listo: 'ok' };

export function JuegoSiNo({ actividad, camara, pasarATocar, volver, onComplete, onRepetir }) {
  const maxVidas = vidasJuego(actividad, 3);
  const evaluacion = enModoEvaluacion();
  const lista = useMemo(() => afirmacionesSino(actividad), [actividad]);
  const total = lista.length;
  const [fase, setFase] = useState('juego'); // juego | fin
  const [i, setI] = useState(0);
  const [vidas, setVidas] = useState(maxVidas);
  const [aciertos, setAciertos] = useState(0);
  const [resultado, setResultado] = useState(null); // { eleccion: 'si'|'no'|null, ok } mientras se muestra
  const [aviso, setAviso] = useState(null); // { tipo: 'ok' | 'mal', texto }
  const [lectura, setLectura] = useState('cargando'); // clave de MENSAJES
  const bloqueado = useRef(false);
  const seguidas = useRef(0); // aciertos seguidos (interno: solo decide cuándo mostrar una frase de ánimo)
  const lector = useRef(crearLectorGesto(camara ? CALIBRAR_MS : 0));
  const relleno = useRef({ si: null, no: null });
  const puntos = useRef({ si: [], no: [] }); // los dos puntos del contador de cabeceos de cada botón
  const ovalo = useRef(null);
  const anillo = useRef(null);
  const puntero = useRef(null);
  const escena = useRef(null);
  const temporizadores = useRef([]);
  useEffect(() => () => temporizadores.current.forEach(clearTimeout), []);
  const actual = lista[i];

  // Fluidez: cada lectura mueve el puntero y llena los indicadores directo en el DOM (sin re-render).
  const responderRef = useRef(() => {});
  const alCara = useCallback((puntosCara, t) => {
    const r = leerGesto(lector.current, giroDe(puntosCara), cabeceoDe(puntosCara), t);
    for (const k of ['si', 'no']) {
      const el = relleno.current[k];
      if (el) el.style.transform = `scaleX(${r[k]})`;
    }
    const dom = r.si > r.no ? 'si' : r.no > r.si ? 'no' : null;
    for (const k of ['si', 'no']) {
      puntos.current[k].forEach((el, n) => {
        const on = r.gesto === k || (dom === k && r.pasos > n) ? '1' : '0';
        if (el && el.dataset.on !== on) el.dataset.on = on;
      });
    }
    pintarOvalo(ovalo.current, anillo.current, bloqueado.current ? 'ok' : ESTADO_OVALO[r.estado], r.progreso);
    const nariz = puntosCara?.[2];
    if (puntero.current) {
      // Sin cara el puntero se atenúa donde estaba (y no se ve mientras no haya detectado ninguna).
      puntero.current.style.opacity = nariz ? '1' : puntero.current.dataset.visto ? '.25' : '0';
      if (nariz) {
        puntero.current.dataset.visto = '1';
        // Video espejado y recortado (object-cover): se convierte a la posición real en pantalla.
        const p = puntoEnPantalla(escena.current?.querySelector('video'), nariz.x, nariz.y);
        puntero.current.style.transform = `translate3d(${p.x * escena.current.clientWidth}px, ${p.y * escena.current.clientHeight}px, 0)`;
      }
    }
    setLectura(r.estado);
    if (r.gesto) responderRef.current(r.gesto);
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
      pedirQuieto(lector.current);
      setResultado(null);
      setAviso(null);
      if (vidasRestantes <= 0 || i + 1 >= total) setFase('fin');
      else setI(i + 1);
    }, espera));
  };

  const responder = (eleccion) => {
    if (bloqueado.current || fase !== 'juego' || !actual) return;
    bloqueado.current = true;
    const bien = (eleccion === 'si') === actual.verdadero;
    const extra = actual.explicacion ? ` ${actual.explicacion}` : '';
    setResultado({ eleccion, ok: bien });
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
      setAviso({ tipo: 'mal', texto: revelarCorrecta() ? `No: es ${actual.verdadero ? 'verdadero' : 'falso'}.${extra}` : 'No era esa.' });
      siguiente(v, PAUSA_MS + 900);
    }
  };
  responderRef.current = responder;

  function agotar() {
    if (bloqueado.current || fase !== 'juego' || !actual) return;
    bloqueado.current = true;
    seguidas.current = 0;
    const v = vidas - 1;
    sonar('incorrecto');
    setVidas(v);
    setResultado({ eleccion: null, ok: false });
    setAviso({ tipo: 'mal', texto: revelarCorrecta() ? `¡Se acabó el tiempo! Era ${actual.verdadero ? 'verdadero' : 'falso'}.` : '¡Se acabó el tiempo!' });
    siguiente(v, PAUSA_MS + 900);
  }

  // Teclado (en los dos modos): S o ← = sí, N o → = no.
  useEffect(() => {
    if (fase !== 'juego') return undefined;
    const tecla = (e) => {
      const k = e.key.toLowerCase();
      if (k === 's' || k === 'arrowleft') responderRef.current('si');
      else if (k === 'n' || k === 'arrowright') responderRef.current('no');
    };
    window.addEventListener('keydown', tecla);
    return () => window.removeEventListener('keydown', tecla);
  }, [fase]);

  if (!total) return <p className="tarjeta text-center font-bold">Esta actividad no tiene afirmaciones de verdadero o falso.</p>;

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

  const boton = (k) => {
    const esSi = k === 'si';
    const correcto = esSi === actual.verdadero;
    const marcado = resultado && (resultado.eleccion === k || (!resultado.ok && correcto && revelarCorrecta()));
    const estado = !marcado ? '' : correcto ? 'rs-ok' : 'rs-mal';
    const Icono = esSi ? ThumbsUp : ThumbsDown;
    const Gesto = estado === 'rs-ok' ? Check : estado === 'rs-mal' ? X : esSi ? ArrowUpDown : ArrowLeftRight;
    return (
      <button
        type="button"
        onClick={() => responder(k)}
        disabled={Boolean(resultado)}
        aria-label={esSi ? 'Sí, es verdad' : 'No, es falso'}
        className={`rs-lado ${esSi ? 'rs-izq' : 'rs-der'} ${estado}`}
      >
        <span
          ref={(n) => {
            relleno.current[k] = n;
          }}
          aria-hidden="true"
          className="rs-relleno"
          style={{ transform: 'scaleX(0)' }}
        />
        {(camara || estado) && (
          <span className="rs-flecha" aria-hidden="true">
            <Gesto className="size-full" strokeWidth={3} />
          </span>
        )}
        <span className="rs-sn-cuerpo">
          <Icono className="rs-sn-pulgar" strokeWidth={2.6} aria-hidden="true" />
          <span className="rs-texto" style={{ '--k': 7 }}>
            {esSi ? 'Sí' : 'No'}
          </span>
          {camara && (
            <span className="rs-puntos" aria-hidden="true">
              {[0, 1].map((n) => (
                <i
                  key={n}
                  ref={(el) => {
                    puntos.current[k][n] = el;
                  }}
                  data-on="0"
                />
              ))}
            </span>
          )}
        </span>
      </button>
    );
  };

  const textoCamara = camEstado === 'activo' ? (lectura === 'listo' && evaluacion ? '' : MENSAJES[lectura]) : '';
  const textoBase = !camara ? (evaluacion ? '' : 'Toca Sí o No (o usa las teclas S / N).') : textoCamara;
  const texto = aviso?.texto || textoBase;
  const tipo = aviso?.tipo || (texto ? 'info' : null);

  return (
    <div className="tarjeta rs-carta overflow-hidden" style={{ '--std-color': COLOR, '--rs-fondo': '#ccfbf1' }}>
      <h2 className="sr-only">{actividad.titulo || 'Sí o no con la cabeza'}</h2>

      {/* La escena es lo único que se ve: index.css le da todo el alto libre. */}
      <div className="esc-camara">
        <div className="esc-area">
          <div ref={escena} className={`escenario rs-escena rs-sn ${camara ? '' : 'rs-toque'}`}>
            {camara && (
              <>
                <video ref={videoRef} playsInline muted className="rs-video" aria-hidden="true" />
                <div className="rs-velo" aria-hidden="true" />
              </>
            )}
            <RelojEscena segundos={SEGUNDOS_SINO} activo={relojActivo} reinicio={i} onFin={agotar} />

            <div className="rs-dentro">
              <div className="rs-top">
                <MarcadorEscena hechas={i} total={total} vidas={vidas} maxVidas={maxVidas} etiquetaProgreso={`Afirmación ${i + 1} de ${total}`} volver={volver} sobreVideo={camara && camEstado === 'activo'} />
                <CintaPregunta key={`a${i}`} texto={actual.texto} etiqueta="Escuchar la afirmación" className="rs-preg">
                  {resultado && <span className={`rs-vf ${actual.verdadero ? 'rs-v' : 'rs-f'}`}>{actual.verdadero ? 'Verdadero' : 'Falso'}</span>}
                </CintaPregunta>
              </div>

              <div className="rs-campo">
                {camara && camEstado === 'activo' && <OvaloRostro cajaRef={ovalo} anilloRef={anillo} />}
                <div className="rs-lados">
                  {boton('si')}
                  {boton('no')}
                </div>
              </div>

              <Estado tipo={tipo} texto={texto} />
            </div>

            {camara && camEstado === 'activo' && (
              <div ref={puntero} className="rs-nariz" aria-hidden="true">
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
      <style>{ESTILOS}</style>
    </div>
  );
}

const ESTILOS = `
.rs-sn { --ov-abajo: 38%; }
.rs-sn .rs-izq { --a: #15803d; --t: #14532d; --f: #dcfce7; }
.rs-sn .rs-der { --a: #b91c1c; --t: #7f1d1d; --f: #fee2e2; }
.rs-sn .rs-lado { background: var(--f); color: var(--t); border-color: var(--a); }
.rs-sn .rs-relleno { transform-origin: left; background: color-mix(in srgb, var(--a) 30%, transparent); }
.rs-sn .rs-sn-cuerpo { position: relative; display: grid; justify-items: center; gap: calc(1.5 * var(--u)); }
.rs-sn .rs-sn-pulgar { width: clamp(2rem, calc(11 * var(--u)), 4.2rem); height: clamp(2rem, calc(11 * var(--u)), 4.2rem); color: var(--a); transition: color .2s; }
.rs-sn .rs-lado.rs-ok { background: #047857; border-color: #047857; color: #fff; }
.rs-sn .rs-lado.rs-mal { background: #be123c; border-color: #be123c; color: #fff; }
.rs-sn .rs-lado.rs-ok .rs-sn-pulgar, .rs-sn .rs-lado.rs-mal .rs-sn-pulgar { color: #fff; }
.rs-sn .rs-puntos { display: flex; gap: max(.4rem, calc(2 * var(--u))); }
.rs-sn .rs-puntos i { width: max(.75rem, calc(2.8 * var(--u))); height: max(.75rem, calc(2.8 * var(--u))); border-radius: 50%; border: 2px solid var(--a); background: transparent; transition: background .15s; }
.rs-sn .rs-puntos i[data-on='1'] { background: var(--a); }
.rs-sn .rs-lado.rs-ok .rs-puntos i, .rs-sn .rs-lado.rs-mal .rs-puntos i { border-color: #fff; }
.rs-sn .rs-vf { flex: none; padding: .2rem .7rem; border-radius: 999px; background: #fff; font-size: .875rem; font-weight: 900; }
.rs-sn .rs-vf.rs-v { color: #047857; }
.rs-sn .rs-vf.rs-f { color: #be123c; }
@container (max-aspect-ratio: 11/10) {
  .rs-sn .rs-lado { height: min(34%, 12rem); }
}
`;

export default function SiNoCabeza({ actividad, onComplete }) {
  const maxVidas = vidasJuego(actividad, 3); // configurable desde la plataforma (actividad.vidas)
  const [partida, setPartida] = useState(0);
  return (
    <ModoRostro
      actividad={actividad}
      etiqueta="Sí o no con la cabeza"
      instruccion={actividad.instruccion || 'Lee la frase: si es verdad, asiente con la cabeza; si es falsa, niega.'}
      icono={ScanFace}
      color={COLOR}
      reglas={[`${maxVidas} vidas`, 'Cámara: asiente = sí, niega = no', 'Tocando: botones, teclas S / N o ← →']}
      precargar={precargarCara}
    >
      {(p) => <JuegoSiNo key={partida} actividad={actividad} onComplete={onComplete} onRepetir={() => setPartida((n) => n + 1)} {...p} />}
    </ModoRostro>
  );
}
