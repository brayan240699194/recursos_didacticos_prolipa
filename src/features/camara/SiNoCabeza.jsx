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
import { SEGUNDOS_SINO, VIDAS_SINO, afirmacionesSino, cabeceoDe, crearLectorGesto, giroDe, leerGesto, pedirQuieto } from '../../dominio/juegos/sinoLogica.js';

// Sí o no con la cabeza
// Aparece una afirmación sobre el video. Si es verdadera, el estudiante asiente (sí); si es falsa, niega (no).
// Los indicadores de abajo se llenan con el movimiento. Sin cámara: botones, teclas S / N o ← / →.
//
// { tipo: "camara-sino", titulo, instruccion?, afirmaciones: [{ texto, verdadero, explicacion? }] }
// 3 vidas; rapidez y racha dan más puntos.

const COLOR = '#0d9488';
const PAUSA_MS = 1500;
const MENSAJES = {
  cargando: 'Preparando la cámara…',
  sinCara: 'No veo tu cara: ponte frente a la cámara, con buena luz.',
  quieto: 'Quieto un momento…',
  listo: 'Asiente si es verdad, niega si es falso.',
};

function Juego({ actividad, camara, pasarATocar, volver, onComplete, onRepetir }) {
  const lista = useMemo(() => afirmacionesSino(actividad), [actividad]);
  const total = lista.length;
  const [fase, setFase] = useState('juego'); // juego | fin
  const [i, setI] = useState(0);
  const [vidas, setVidas] = useState(VIDAS_SINO);
  const [puntos, setPuntos] = useState(0);
  const [aciertos, setAciertos] = useState(0);
  const [racha, setRacha] = useState(0);
  const [mejorRacha, setMejorRacha] = useState(0);
  const [resultado, setResultado] = useState(null); // { eleccion: 'si'|'no'|null, ok } mientras se muestra
  const [aviso, setAviso] = useState(null); // { tipo: 'ok' | 'mal', texto }
  const [lectura, setLectura] = useState('cargando'); // clave de MENSAJES
  const [chispa, setChispa] = useState(null);
  const [confeti, setConfeti] = useState(0);
  const bloqueado = useRef(false);
  const fraccion = useRef(1);
  const lector = useRef(crearLectorGesto());
  const relleno = useRef({ si: null, no: null });
  const puntero = useRef(null);
  const actual = lista[i];

  // Fluidez: cada lectura mueve el puntero y llena los indicadores directo en el DOM (sin re-render).
  const responderRef = useRef(() => {});
  const alCara = useCallback((puntosCara, t) => {
    const r = leerGesto(lector.current, giroDe(puntosCara), cabeceoDe(puntosCara), t);
    for (const k of ['si', 'no']) {
      const el = relleno.current[k];
      if (el) el.style.transform = `scaleX(${r[k]})`;
    }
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
  const tiempo = useCuentaRegresiva(SEGUNDOS_SINO, relojActivo, () => agotar(), i);
  fraccion.current = tiempo ?? 1;

  const siguiente = (vidasRestantes, espera = PAUSA_MS) => {
    setTimeout(() => {
      bloqueado.current = false;
      pedirQuieto(lector.current);
      setResultado(null);
      setAviso(null);
      setChispa(null);
      if (vidasRestantes <= 0 || i + 1 >= total) setFase('fin');
      else setI(i + 1);
    }, espera);
  };

  const responder = (eleccion) => {
    if (bloqueado.current || fase !== 'juego' || !actual) return;
    bloqueado.current = true;
    const bien = (eleccion === 'si') === actual.verdadero;
    const extra = actual.explicacion ? ` ${actual.explicacion}` : '';
    setResultado({ eleccion, ok: bien });
    if (bien) {
      const nuevaRacha = racha + 1;
      const ganados = puntosAcierto({ base: 100, rapidez: fraccion.current, racha: nuevaRacha });
      sonar(nuevaRacha >= 3 ? 'racha' : 'correcto');
      vibrar([90, 60, 160]);
      setAciertos((a) => a + 1);
      setRacha(nuevaRacha);
      setMejorRacha((m) => Math.max(m, nuevaRacha));
      setPuntos((p) => p + ganados);
      setChispa({ id: Date.now(), eleccion, texto: '¡Bien!' });
      setAviso({ tipo: 'ok', texto: `¡Correcto!${extra}` });
      if (nuevaRacha % 3 === 0 || i + 1 >= total) setConfeti((c) => c + 1);
      siguiente(vidas, extra ? PAUSA_MS + 1200 : PAUSA_MS);
    } else {
      const v = vidas - 1;
      sonar('incorrecto');
      vibrar([100, 50, 100]);
      setVidas(v);
      setRacha(0);
      setAviso({ tipo: 'mal', texto: `No: es ${actual.verdadero ? 'verdadero' : 'falso'}.${extra}` });
      siguiente(v, PAUSA_MS + 900);
    }
  };
  responderRef.current = responder;

  function agotar() {
    if (bloqueado.current || fase !== 'juego' || !actual) return;
    bloqueado.current = true;
    const v = vidas - 1;
    sonar('incorrecto');
    setVidas(v);
    setRacha(0);
    setResultado({ eleccion: null, ok: false });
    setAviso({ tipo: 'mal', texto: `¡Se acabó el tiempo! Era ${actual.verdadero ? 'verdadero' : 'falso'}.` });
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
        puntos={puntos}
        mensaje={vidas <= 0 ? '¡Se acabaron las vidas!' : `¡Muy bien!${mejorRacha > 1 ? ` Mejor racha: ${mejorRacha} seguidas.` : ''}`}
        onRepetir={onRepetir}
        onContinuar={() => onComplete({ aciertos, total, detalle: { puntos, mejorRacha, vidas, modo: camara ? 'camara' : 'toque' } })}
      />
    );

  const boton = (k) => {
    const esSi = k === 'si';
    const correcto = esSi === actual.verdadero;
    const marcado = resultado && (resultado.eleccion === k || (!resultado.ok && correcto));
    const tono = !marcado
      ? `sn-op ${esSi ? 'sn-si' : 'sn-no'} border-[#ffffffcc] bg-[#ffffffeb] text-[#134e4a]`
      : correcto
        ? 'sn-salta border-emerald-500 bg-emerald-500 text-white'
        : 'sn-sacude border-rose-500 bg-rose-500 text-white';
    return (
      <button
        type="button"
        onClick={() => responder(k)}
        disabled={Boolean(resultado)}
        aria-label={esSi ? 'Sí, es verdad' : 'No, es falso'}
        className={`relative flex w-[38cqw] items-center justify-center gap-[1.5cqw] overflow-hidden rounded-[3.5cqw] border-4 px-[2cqw] py-[2.2cqw] font-black shadow-xl transition ${tono}`}
      >
        <span
          ref={(n) => {
            relleno.current[k] = n;
          }}
          aria-hidden="true"
          className={`absolute inset-0 origin-left ${esSi ? 'bg-[#34d39966]' : 'bg-[#fb718566]'}`}
          style={{ transform: 'scaleX(0)' }}
        />
        <span className="relative text-[clamp(1.2rem,6cqw,3rem)] leading-none" aria-hidden="true">
          {esSi ? '👍' : '👎'}
        </span>
        <span className="relative text-left leading-tight">
          <span className="block text-[clamp(.95rem,4.2cqw,2rem)]">{esSi ? 'Sí' : 'No'}</span>
          <span className="block text-[clamp(.65rem,2.4cqw,1.1rem)] opacity-75">
            {camara ? (esSi ? 'asiente' : 'niega') : esSi ? 'es verdad' : 'es falso'}
          </span>
        </span>
        {chispa?.eleccion === k && <Chispas key={chispa.id} x="50%" y="30%" color={COLOR} texto={chispa.texto} />}
      </button>
    );
  };

  const mensaje =
    aviso?.texto ||
    (!camara
      ? 'Toca Sí o No (o usa las teclas S / N).'
      : camEstado === 'activo'
        ? MENSAJES[lectura]
        : camEstado === 'error'
          ? 'La cámara no está disponible: reintenta o juega tocando.'
          : MENSAJES.cargando);

  return (
    <div className="tarjeta sn-tema overflow-hidden">
      <Confetti key={confeti} activo={confeti > 0} />
      <Marcador puntos={puntos} vidas={vidas} combo={racha} tiempo={tiempo} progreso={`${i + 1}/${total}`} />

      <div className="mb-3 flex flex-wrap items-center gap-2 text-xs font-bold">
        <BotonEscuchar texto={actual.texto} etiqueta="Escuchar la afirmación" />
        {racha > 1 && (
          <span key={racha} className="chip animate-pop bg-orange-100 text-orange-800">
            <Flame className="size-4" aria-hidden="true" /> ¡{racha} seguidas!
          </span>
        )}
        <span className="flex-1" />
        <BotonCambiarModo onConfirmar={volver} />
      </div>

      {/* Misma estructura que los demás juegos con cámara: index.css le da todo el alto libre, siempre 4:3. */}
      <div className="esc-camara">
        <div className="esc-area">
          <div className="escenario esc-llena relative aspect-[4/3] overflow-hidden rounded-3xl bg-gradient-to-b from-[#115e59] to-[#042f2e] [container-type:size] [--ratio:1.333]">
            {camara && (
              <video ref={videoRef} playsInline muted className="absolute inset-0 size-full -scale-x-100 object-cover opacity-90" aria-hidden="true" />
            )}

            {/* La afirmación, grande, arriba del video */}
            <div key={`a${i}`} className="sn-entra sn-afirma absolute inset-x-[4cqw] top-[3.5cqw] z-10 flex max-h-[48cqh] items-center justify-center overflow-hidden rounded-[3.5cqw] bg-[#ffffffeb] px-[3cqw] py-[2.5cqw] text-center shadow-xl">
              <h2 className="text-[clamp(1rem,4.6cqw,2.4rem)] leading-snug font-black break-words text-[#134e4a]">{actual.texto}</h2>
              {resultado && (
                <span
                  className={`absolute top-[1.2cqw] right-[1.5cqw] rounded-full px-[1.6cqw] py-[0.4cqw] text-[clamp(.6rem,2.2cqw,1rem)] font-black text-white ${actual.verdadero ? 'bg-emerald-600' : 'bg-rose-600'}`}
                >
                  {actual.verdadero ? 'Verdadero' : 'Falso'}
                </span>
              )}
            </div>

            {camara && camEstado === 'activo' && (
              <div ref={puntero} className="pointer-events-none absolute z-20 size-0 opacity-0" aria-hidden="true">
                <span className="absolute top-[-1.6cqw] left-[-1.6cqw] size-[3.2cqw] rounded-full border-[0.7cqw] border-[#ffffff] bg-[#facc15] shadow-[0_0_2cqw_#facc15]" />
              </div>
            )}

            <div className="absolute inset-x-[3cqw] bottom-[3cqw] z-20 flex items-end justify-between">
              {boton('si')}
              {boton('no')}
            </div>

            {camara && camEstado !== 'activo' && (
              <div className="absolute inset-0 z-30 flex items-center justify-center bg-[#042f2ecc] p-4 text-center text-white">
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
        @keyframes sn-entra { from { opacity: 0; transform: translateY(-8px) scale(.97) } to { opacity: 1; transform: none } }
        .sn-entra { animation: sn-entra .35s ease-out both }
        @keyframes sn-sacude { 0%,100% { transform: translateX(0) } 20% { transform: translateX(-8px) } 45% { transform: translateX(7px) } 70% { transform: translateX(-4px) } }
        .sn-sacude { animation: sn-sacude .45s ease-in-out }
        @keyframes sn-salta { 0% { transform: scale(1) } 40% { transform: scale(1.1) } 100% { transform: scale(1) } }
        .sn-salta { animation: sn-salta .45s cubic-bezier(.34,1.56,.64,1) }
        @media (prefers-reduced-motion: reduce) { .sn-entra, .sn-sacude, .sn-salta { animation: none } }
        /* Tema infantil: degradado suave, consigna en cinta fuerte, escena con borde de 4 px y sombra sólida, respuestas de color que se hunden. */
        .tarjeta.sn-tema { background: linear-gradient(160deg, #e0f2fe 0%, #f0f9ff 55%, #fef9c3 100%); border: 2px solid #bae6fd; }
        :root.oscuro .tarjeta.sn-tema { background: linear-gradient(160deg, #13202e 0%, #18202a 60%, #2a2418 100%); border-color: #075985; }
        .vista-completa .ajuste-caja > .modo-juego > .tarjeta.sn-tema { background: linear-gradient(160deg, #e0f2fe 0%, #f0f9ff 55%, #fef9c3 100%) !important; border: 2px solid #bae6fd !important; }
        :root.oscuro .vista-completa .ajuste-caja > .modo-juego > .tarjeta.sn-tema { background: linear-gradient(160deg, #13202e 0%, #18202a 60%, #2a2418 100%) !important; border-color: #075985 !important; }
        .sn-tema .escenario { border: 2px solid #0ea5e9; box-shadow: 0 11px 24px -9px #0369a1; }
        :root.oscuro .sn-tema .escenario { border-color: #0369a1; box-shadow: 0 11px 24px -9px #0c4a6e; }
        .sn-tema .sn-op { --k: #ec4899; border-color: var(--k); background: color-mix(in srgb, var(--k) 16%, #ffffff); color: color-mix(in srgb, var(--k) 55%, #0f172a); box-shadow: 0 10px 22px -8px color-mix(in srgb, var(--k) 75%, #000); }
        .sn-tema .sn-op:not(:disabled):active { transform: translateY(5px); box-shadow: none; }
        @media (max-width: 640px) { .tarjeta.sn-tema { padding: .5rem; border-width: 2px; } .sn-tema .escenario { border-width: 2px; box-shadow: 0 9px 20px -7px #0369a1; } }
        .sn-tema .sn-op.sn-si { --k: #16a34a; }
        .sn-tema .sn-op.sn-no { --k: #e11d48; }
        .sn-tema .escenario { background: linear-gradient(180deg, #0284c7, #082f49); }
        .sn-tema .sn-afirma { border: 2px solid #fde047; box-shadow: 0 9px 20px -7px #facc15; }
        .sn-tema .chip.bg-orange-100 { background: #fff; color: #3730a3; border: 2px solid #c7d2fe; }
      `}</style>
    </div>
  );
}

export default function SiNoCabeza({ actividad, onComplete }) {
  const [partida, setPartida] = useState(0);
  return (
    <ModoCamara
      actividad={actividad}
      etiqueta="Sí o no con la cabeza"
      instruccion={actividad.instruccion || 'Lee la frase: si es verdad, asiente con la cabeza; si es falsa, niega.'}
      icono={ScanFace}
      color={COLOR}
      reglas={[`${VIDAS_SINO} vidas`, '👍 asiente = sí · 👎 niega = no', 'Rapidez = más puntos']}
      sinTarjeta
      precargar={precargarCara}
    >
      {(p) => <Juego key={partida} actividad={actividad} onComplete={onComplete} onRepetir={() => setPartida((n) => n + 1)} {...p} />}
    </ModoCamara>
  );
}
