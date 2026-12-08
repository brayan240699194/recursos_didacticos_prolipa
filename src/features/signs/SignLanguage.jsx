import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import Boton from '../../ui/componentes/Boton.jsx';
import { BotonEscuchar, Retroalimentacion } from '../../ui/componentes/Comunes.jsx';
import { sonar } from '../../ui/sonido.js';
import Encabezado from '../lesson/activities/Encabezado.jsx';
import HandIllustration from './HandIllustration.jsx';
import { DEDOS, NOMBRES_DEDO, compararSena, consejo, estadoDedos } from '../../dominio/senas/handShape.js';
import { useHandTracking } from './useHandTracking.js';
import { mezclar } from '../../dominio/comun/utilidades.js';

// ============================================================================
//  Lengua de señas (asignatura de inclusión)
//  1) APRENDER: ilustración generada + descripción + nombre leído en voz alta.
//  2) PRACTICAR CON CÁMARA: MediaPipe detecta 21 puntos de la mano en el navegador y
//     handShape.js compara qué dedos están extendidos con el patrón de la seña.
//  3) SIN CÁMARA: reconocimiento visual (¿qué seña es esta?) → nadie se queda fuera.
//  El contenido de señas debe validarse con docentes/intérpretes de LSEC
//  (Lengua de Señas Ecuatoriana) y la comunidad sorda.
// ============================================================================

const FRAMES_ESTABLES = 8; // ~0,5 s sosteniendo la seña
const CONEXIONES = [[0, 1], [1, 2], [2, 3], [3, 4], [0, 5], [5, 6], [6, 7], [7, 8], [5, 9], [9, 10], [10, 11], [11, 12], [9, 13], [13, 14], [14, 15], [15, 16], [13, 17], [17, 18], [18, 19], [19, 20], [0, 17]];

function Aprender({ senas, onListo }) {
  const [i, setI] = useState(0);
  const s = senas[i];
  return (
    <div>
      <div className="flex flex-col items-center gap-4 rounded-3xl bg-pink-50 p-5 sm:flex-row">
        <HandIllustration dedos={s.dedos} tamano={150} />
        <div className="flex-1 text-center sm:text-left">
          <p className="text-5xl font-extrabold text-pink-700">
            {s.emoji && <span aria-hidden="true">{s.emoji} </span>}
            {s.nombre}
          </p>
          <p className="mt-2 text-lg">{s.descripcion}</p>
          <ul className="mt-3 flex flex-wrap justify-center gap-1 sm:justify-start" aria-label="Dedos">
            {DEDOS.map((d) =>
              s.dedos[d] == null ? null : (
                <li key={d} className={`chip ${Number(s.dedos[d]) ? 'bg-pink-200 text-pink-900' : 'bg-white text-slate-500 ring-1 ring-slate-200'}`}>
                  {NOMBRES_DEDO[d]} {Number(s.dedos[d]) ? '☝️ arriba' : '✊ doblado'}
                </li>
              ),
            )}
          </ul>
          <div className="mt-3 flex justify-center sm:justify-start">
            <BotonEscuchar texto={`${s.nombre}. ${s.descripcion}`} />
          </div>
        </div>
      </div>
      <p className="mt-3 text-center text-sm text-slate-500">
        Seña {i + 1} de {senas.length} · ¡Imítala con tu mano!
      </p>
      <div className="mt-4 flex gap-3">
        <Boton variante="secundario" disabled={i === 0} onClick={() => setI(i - 1)}>
          ←
        </Boton>
        {i + 1 < senas.length ? (
          <Boton className="flex-1" onClick={() => setI(i + 1)}>
            Siguiente seña →
          </Boton>
        ) : (
          <Boton className="flex-1" variante="exito" onClick={onListo}>
            ¡Ya las aprendí! Practicar
          </Boton>
        )}
      </div>
    </div>
  );
}

function PracticaCamara({ senas, onFin, onSinCamara }) {
  const [i, setI] = useState(0);
  const [estadoMano, setEstadoMano] = useState(null);
  const [logradas, setLogradas] = useState([]);
  const [exito, setExito] = useState(false);
  const establesRef = useRef(0);
  const canvasRef = useRef(null);
  const exitoRef = useRef(false);
  const s = senas[i];

  const alPuntos = useCallback(
    (lm) => {
      // Dibujo liviano del esqueleto de la mano (espejado como el video)
      const c = canvasRef.current;
      if (c) {
        const ctx = c.getContext('2d');
        ctx.clearRect(0, 0, c.width, c.height);
        if (lm) {
          const p = (k) => [(1 - lm[k].x) * c.width, lm[k].y * c.height];
          ctx.strokeStyle = '#ec4899';
          ctx.lineWidth = 4;
          for (const [a, b] of CONEXIONES) {
            ctx.beginPath();
            ctx.moveTo(...p(a));
            ctx.lineTo(...p(b));
            ctx.stroke();
          }
          ctx.fillStyle = '#fff';
          for (let k = 0; k < 21; k++) {
            ctx.beginPath();
            ctx.arc(...p(k), 4, 0, Math.PI * 2);
            ctx.fill();
          }
        }
      }
      const est = estadoDedos(lm);
      setEstadoMano(est);
      if (exitoRef.current) return;
      if (est && compararSena(est, s.dedos).coincide) {
        establesRef.current++;
        if (establesRef.current >= FRAMES_ESTABLES) {
          exitoRef.current = true;
          setExito(true);
          sonar('correcto');
        }
      } else establesRef.current = 0;
    },
    [s],
  );

  const { videoRef, estado, error, iniciar, detener } = useHandTracking(alPuntos);

  useEffect(() => {
    iniciar();
  }, [iniciar]);

  const siguiente = (logro) => {
    const nuevas = logro ? [...logradas, s.nombre] : logradas;
    setLogradas(nuevas);
    exitoRef.current = false;
    establesRef.current = 0;
    setExito(false);
    if (i + 1 < senas.length) setI(i + 1);
    else {
      detener();
      onFin({ aciertos: nuevas.length, total: senas.length, detalle: { logradas: nuevas, modo: 'camara' } });
    }
  };

  const { diferencias } = compararSena(estadoMano, s.dedos);

  if (estado === 'error')
    return (
      <div className="rounded-2xl bg-amber-50 p-4 text-center">
        <p className="font-semibold text-amber-900">{error}</p>
        <Boton className="mt-3" variante="aviso" onClick={onSinCamara}>
          Practicar sin cámara
        </Boton>
      </div>
    );

  return (
    <div className="grid gap-4 md:grid-cols-2">
      <div className="relative overflow-hidden rounded-3xl bg-slate-900" style={{ aspectRatio: '4 / 3' }}>
        <video ref={videoRef} className="absolute inset-0 h-full w-full -scale-x-100 object-cover" playsInline muted aria-label="Vista de tu cámara (espejo)" />
        <canvas ref={canvasRef} width={320} height={240} className="absolute inset-0 h-full w-full" aria-hidden="true" />
        {estado === 'cargando' && <p className="absolute inset-0 flex items-center justify-center text-white">Preparando la cámara… 📷</p>}
        {exito && <p className="absolute inset-0 flex animate-pop items-center justify-center bg-emerald-500/60 text-7xl" aria-hidden="true">✅</p>}
        <span className="absolute bottom-2 left-2 rounded-full bg-black/50 px-2 py-0.5 text-xs text-white">🔒 La imagen no sale de este equipo</span>
      </div>

      <div>
        <p className="text-sm font-bold text-slate-500">
          Seña {i + 1} de {senas.length}
        </p>
        <div className="mt-1 flex items-center gap-3">
          <HandIllustration dedos={s.dedos} resaltar={estadoMano ? diferencias : []} tamano={96} />
          <div>
            <p className="text-4xl font-extrabold text-pink-700">{s.nombre}</p>
            <p className="text-sm text-slate-600">{s.descripcion}</p>
          </div>
        </div>
        <ul className="mt-3 grid grid-cols-5 gap-1" aria-label="Dedos detectados">
          {DEDOS.map((d) => {
            const det = estadoMano?.[d];
            const ok = s.dedos[d] == null || (det != null && Number(s.dedos[d]) === det);
            return (
              <li key={d} className={`rounded-xl p-1 text-center text-xs font-bold ${!estadoMano ? 'bg-slate-100 text-slate-400' : ok ? 'bg-emerald-100 text-emerald-800' : 'bg-rose-100 text-rose-800'}`}>
                {NOMBRES_DEDO[d]}
                <br />
                {det == null ? '—' : det ? '☝️' : '✊'}
              </li>
            );
          })}
        </ul>
        <p className="mt-3 min-h-7 text-lg font-semibold" aria-live="polite">
          {!estadoMano ? '✋ Muestra tu mano a la cámara' : exito ? '¡Lo hiciste! 🎉' : consejo(diferencias, s.dedos)}
        </p>
        <div className="mt-3 flex gap-2">
          {exito ? (
            <Boton variante="exito" className="flex-1" onClick={() => siguiente(true)} autoFocus>
              Continuar
            </Boton>
          ) : (
            <Boton variante="fantasma" onClick={() => siguiente(false)}>
              Saltar esta seña
            </Boton>
          )}
        </div>
      </div>
    </div>
  );
}

function PracticaSinCamara({ senas, onFin }) {
  const orden = useMemo(() => mezclar(senas), [senas]);
  const [i, setI] = useState(0);
  const [eleccion, setEleccion] = useState(null);
  const [aciertos, setAciertos] = useState(0);
  const s = orden[i];
  const opciones = useMemo(() => mezclar([s, ...mezclar(senas.filter((x) => x !== s)).slice(0, 2)]), [s, senas]);
  const ok = eleccion === s.nombre;

  return (
    <div>
      <p className="mb-3 text-center font-semibold">¿Qué seña es esta?</p>
      <div className="flex justify-center rounded-3xl bg-pink-50 p-4">
        <HandIllustration dedos={s.dedos} tamano={130} />
      </div>
      <div className="mt-4 grid grid-cols-3 gap-2">
        {opciones.map((o) => (
          <button
            key={o.nombre}
            type="button"
            disabled={eleccion !== null}
            onClick={() => {
              setEleccion(o.nombre);
              const bien = o.nombre === s.nombre;
              sonar(bien ? 'correcto' : 'incorrecto');
              if (bien) setAciertos((a) => a + 1);
            }}
            className={`rounded-2xl border-2 border-b-4 p-3 text-2xl font-extrabold ${
              eleccion && o.nombre === s.nombre ? 'border-emerald-500 bg-emerald-50' : eleccion === o.nombre ? 'border-rose-400 bg-rose-50' : 'border-slate-200 bg-white'
            }`}
          >
            {o.nombre}
          </button>
        ))}
      </div>
      {eleccion && (
        <Retroalimentacion
          tipo={ok ? 'ok' : 'error'}
          titulo={ok ? '¡Correcto!' : `Era «${s.nombre}»`}
          accion={
            <Boton
              variante="exito"
              onClick={() => {
                if (i + 1 < orden.length) {
                  setI(i + 1);
                  setEleccion(null);
                } else onFin({ aciertos, total: orden.length, detalle: { modo: 'sin-camara' } });
              }}
            >
              Continuar
            </Boton>
          }
        />
      )}
    </div>
  );
}

export default function SignLanguage({ actividad, onComplete }) {
  const [fase, setFase] = useState('aprender'); // aprender | elegir | camara | sin-camara
  const senas = actividad.senas;

  return (
    <div className="tarjeta">
      <Encabezado tipo={`🤟 Lengua de señas ${actividad.lengua ? `· ${actividad.lengua}` : ''}`} titulo={actividad.titulo} instruccion={actividad.instruccion} />
      {fase === 'aprender' && <Aprender senas={senas} onListo={() => setFase('elegir')} />}
      {fase === 'elegir' && (
        <div className="grid gap-3 sm:grid-cols-2">
          <button type="button" onClick={() => setFase('camara')} className="tarjeta border-b-4 border-pink-300 text-center hover:bg-pink-50">
            <p className="text-5xl" aria-hidden="true">📷</p>
            <p className="mt-2 text-lg font-bold">Practicar con cámara</p>
            <p className="text-sm text-slate-500">La app reconoce tu mano en este equipo</p>
          </button>
          <button type="button" onClick={() => setFase('sin-camara')} className="tarjeta border-b-4 border-slate-300 text-center hover:bg-slate-50">
            <p className="text-5xl" aria-hidden="true">🖐️</p>
            <p className="mt-2 text-lg font-bold">Practicar sin cámara</p>
            <p className="text-sm text-slate-500">Reconoce las señas en dibujos</p>
          </button>
        </div>
      )}
      {fase === 'camara' && <PracticaCamara senas={senas} onFin={onComplete} onSinCamara={() => setFase('sin-camara')} />}
      {fase === 'sin-camara' && <PracticaSinCamara senas={senas} onFin={onComplete} />}
    </div>
  );
}
