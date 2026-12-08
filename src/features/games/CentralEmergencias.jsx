import { useEffect, useMemo, useRef, useState } from 'react';
import { Flame, Keyboard, MapPin, PhoneCall, PhoneIncoming, PhoneOff, Radio, Siren } from 'lucide-react';
import Boton from '../../ui/componentes/Boton.jsx';
import { BotonEscuchar } from '../../ui/componentes/Comunes.jsx';
import Confetti from '../../ui/componentes/Confetti.jsx';
import { sonar } from '../../ui/sonido.js';
import { FinJuego, InicioJuego, Marcador, useCuentaRegresiva } from './comun.jsx';
import {
  AUTO_CONTESTAR_MS,
  CARACTERES_POR_SEG,
  MAPA,
  SEGUNDOS_LLAMADA,
  barrasSenal,
  caracteresVisibles,
  codigoUnidad,
  datosLlamada,
  horaConsola,
  iconoUnidad,
  puntoIncidente,
  puntosDespacho,
  rondasDe,
  rutaCalles,
  teclaAProtocolo,
  tiempoMedio,
} from '../../dominio/juegos/centralLogica.js';
import { mezclar } from '../../dominio/comun/utilidades.js';

// Central de emergencias
// Consola de despacho de la «Central de Ayuda». Entra una llamada (timbre, tarjeta que parpadea; se
// contesta con el botón o sola tras 1 s). La transcripción se escribe en vivo y plantea la pregunta.
// En el panel de protocolos se despacha la unidad correcta antes de que se corte la señal.
// · Correcta: ruta animada en el mapa + explicación, puntos por señal restante y racha.
// · Protocolo incorrecto: vida menos, ese botón queda descartado y el llamante SIGUE en línea (la señal
//   no se repone): se puede corregir enseguida.
// · Señal agotada: llamada perdida (vida menos) y el mismo llamante vuelve a llamar («RELLAMADA»).
// Un acierto solo cuenta en `aciertos` si la llamada se resolvió sin errores ni cortes.
//
// { tipo: "emergencias", titulo?, instruccion?,
//   rondas: [{ pregunta, opciones: [2..4], correcta, explicacion?, contexto?, llamante?, ubicacion?, iconos?: string[] }] }

const LETRAS = ['A', 'B', 'C', 'D'];
const LINEA_CENTRAL = 'Central de Ayuda, ¿cuál es su emergencia?';

const esTactil = () =>
  typeof window !== 'undefined' && (window.matchMedia?.('(any-pointer: coarse)').matches || (navigator.maxTouchPoints || 0) > 0);
const prefiereReducido = () => typeof window !== 'undefined' && !!window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

function vibrar(patron) {
  try {
    if (typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') navigator.vibrate(patron);
  } catch {
    /* sin vibración */
  }
}

function Led({ color, encendido = true, parpadea = false, etiqueta }) {
  return (
    <span className="flex items-center gap-1 text-[10px] font-black tracking-wider text-[#94a3b8]">
      <span
        className={`size-2.5 rounded-full ${parpadea ? 'cen-led' : ''}`}
        style={{ background: encendido ? color : '#334155', boxShadow: encendido ? `0 0 8px ${color}` : 'none' }}
        aria-hidden="true"
      />
      {etiqueta}
    </span>
  );
}

export default function CentralEmergencias({ actividad, onComplete }) {
  const rondas = useMemo(() => rondasDe(actividad), [actividad]);
  const tactil = useMemo(esTactil, []);
  const reducido = useMemo(prefiereReducido, []);

  const [fase, setFase] = useState('inicio'); // inicio | juego | fin
  const [etapa, setEtapa] = useState('sonando'); // sonando | transcribiendo | activa | despachada | perdida
  const [i, setI] = useState(0);
  const [vidas, setVidas] = useState(3);
  const [puntos, setPuntos] = useState(0);
  const [aciertos, setAciertos] = useState(0);
  const [racha, setRacha] = useState(0);
  const [mejorRacha, setMejorRacha] = useState(0);
  const [atendidas, setAtendidas] = useState(0);
  const [perdidas, setPerdidas] = useState(0);
  const [errores, setErrores] = useState(0);
  const [orden, setOrden] = useState([]);
  const [descartadas, setDescartadas] = useState([]);
  const [elegida, setElegida] = useState(null); // posición del protocolo correcto despachado
  const [mal, setMal] = useState(null); // { pos, n } para sacudir el botón equivocado
  const [chars, setChars] = useState(0);
  const [rellamada, setRellamada] = useState(false);
  const [clave, setClave] = useState(0);
  const [aviso, setAviso] = useState(null);
  const [confeti, setConfeti] = useState(0);
  const [reloj, setReloj] = useState(() => horaConsola());
  const [partida, setPartida] = useState(0);

  const ronda = rondas[i];
  const timers = useRef(new Set());
  const etapaRef = useRef(etapa);
  etapaRef.current = etapa;
  const errorEnRonda = useRef(false);
  const inicioLlamada = useRef(0);
  const tiempos = useRef([]);

  const esperar = (fn, ms) => {
    const id = setTimeout(() => {
      timers.current.delete(id);
      fn();
    }, ms);
    timers.current.add(id);
  };
  useEffect(() => () => timers.current.forEach(clearTimeout), []);

  const irA = (e) => {
    etapaRef.current = e;
    setEtapa(e);
  };

  const llamada = ronda ? datosLlamada(ronda, i) : null;
  const textoLlamante = ronda ? `${rellamada ? 'Se cortó… ¡sigo aquí! Repito:' : llamada.apertura} ${ronda.pregunta}` : '';

  const contestar = () => {
    if (etapaRef.current !== 'sonando') return;
    inicioLlamada.current = performance.now();
    setChars(0);
    irA('transcribiendo');
    sonar('click');
  };

  const iniciarLlamada = (indice, esRellamada = false) => {
    if (!esRellamada) errorEnRonda.current = false;
    setOrden(mezclar(rondas[indice].opciones.map((_, k) => k)));
    setDescartadas([]);
    setElegida(null);
    setMal(null);
    setChars(0);
    setRellamada(esRellamada);
    setAviso(null);
    irA('sonando');
    sonar('luz');
    esperar(() => etapaRef.current === 'sonando' && sonar('luz'), 450);
    vibrar([200, 100, 200]);
    esperar(contestar, AUTO_CONTESTAR_MS);
  };

  const siguiente = () => {
    if (i + 1 >= rondas.length) setFase('fin');
    else {
      setI(i + 1);
      iniciarLlamada(i + 1);
    }
  };

  // Transcripción en vivo: se escribe letra a letra; al terminar empieza a bajar la señal
  useEffect(() => {
    if (fase !== 'juego' || etapa !== 'transcribiendo') return undefined;
    const total = textoLlamante.length;
    if (reducido) {
      setChars(total);
      irA('activa');
      setClave((c) => c + 1);
      return undefined;
    }
    const inicio = performance.now();
    let raf;
    const paso = (t) => {
      const n = caracteresVisibles(total, t - inicio, CARACTERES_POR_SEG);
      setChars(n);
      if (n >= total) {
        if (etapaRef.current === 'transcribiendo') {
          irA('activa');
          setClave((c) => c + 1);
        }
        return;
      }
      raf = requestAnimationFrame(paso);
    };
    raf = requestAnimationFrame(paso);
    return () => cancelAnimationFrame(raf);
  }, [fase, etapa, textoLlamante, reducido]);

  // Reloj de la consola
  useEffect(() => {
    if (fase !== 'juego') return undefined;
    const id = setInterval(() => setReloj(horaConsola()), 1000);
    return () => clearInterval(id);
  }, [fase]);

  // Señal de la llamada
  const fraccion = useCuentaRegresiva(
    SEGUNDOS_LLAMADA,
    fase === 'juego' && etapa === 'activa',
    () => {
      if (etapaRef.current !== 'activa') return;
      irA('perdida');
      errorEnRonda.current = true;
      setRacha(0);
      setPerdidas((p) => p + 1);
      const v = vidas - 1;
      setVidas(v);
      sonar('choque');
      vibrar([120, 60, 120]);
      setAviso({ tipo: 'mal', texto: v <= 0 ? 'Llamada perdida 📵 · ¡Se acabaron las vidas!' : 'Llamada perdida 📵 · La señal se cortó. −1 vida' });
      if (v <= 0) return esperar(() => setFase('fin'), reducido ? 700 : 1700);
      esperar(() => iniciarLlamada(i, true), reducido ? 900 : 2000);
    },
    clave,
  );

  const despachar = (pos) => {
    if (fase !== 'juego' || !['transcribiendo', 'activa'].includes(etapaRef.current)) return;
    if (descartadas.includes(pos)) return;
    const idx = orden[pos];
    if (idx == null) return;
    if (idx === ronda.correcta) {
      const restante = etapaRef.current === 'activa' ? (fraccion ?? 0) : 1;
      irA('despachada');
      setChars(textoLlamante.length);
      const primerIntento = !errorEnRonda.current;
      const nuevaRacha = racha + 1;
      const ganados = puntosDespacho({ fraccion: restante, racha: nuevaRacha, primerIntento });
      tiempos.current.push(performance.now() - inicioLlamada.current);
      setElegida(pos);
      setAtendidas((a) => a + 1);
      setRacha(nuevaRacha);
      setMejorRacha((m) => Math.max(m, nuevaRacha));
      setPuntos((p) => p + ganados);
      if (primerIntento) setAciertos((a) => a + 1);
      setConfeti((c) => c + 1);
      sonar('silbato');
      esperar(() => sonar('correcto'), 200);
      vibrar([40, 30, 80]);
      setAviso({ tipo: 'ok', texto: `Unidad despachada ✅ +${ganados}${nuevaRacha > 1 ? ` · racha de ${nuevaRacha}` : ''}${ronda.explicacion ? ` · ${ronda.explicacion}` : ''}` });
      esperar(siguiente, reducido ? 1800 : ronda.explicacion ? 3200 : 2400);
    } else {
      errorEnRonda.current = true;
      setRacha(0);
      setErrores((e) => e + 1);
      setDescartadas((d) => [...d, pos]);
      setMal((m) => ({ pos, n: (m?.n || 0) + 1 }));
      const v = vidas - 1;
      setVidas(v);
      sonar('incorrecto');
      vibrar([100, 50, 100]);
      if (v <= 0) {
        irA('perdida');
        setAviso({ tipo: 'mal', texto: 'Protocolo incorrecto ❌ · ¡Se acabaron las vidas!' });
        return esperar(() => setFase('fin'), reducido ? 700 : 1700);
      }
      setAviso({ tipo: 'mal', texto: 'Protocolo incorrecto ❌ · −1 vida. El llamante sigue en línea: ¡corrige rápido!' });
    }
  };

  // Teclado: Enter/Espacio contesta; 1-4 o A-D despacha
  useEffect(() => {
    if (fase !== 'juego') return undefined;
    const abajo = (e) => {
      if (e.ctrlKey || e.metaKey || e.altKey || e.target.closest?.('input, textarea, select')) return;
      if (etapaRef.current === 'sonando' && (e.key === 'Enter' || e.key === ' ')) {
        e.preventDefault();
        contestar();
        return;
      }
      const k = teclaAProtocolo(e.key, orden.length);
      if (k >= 0) {
        e.preventDefault();
        despachar(k);
      }
    };
    window.addEventListener('keydown', abajo);
    return () => window.removeEventListener('keydown', abajo);
  });

  const empezar = () => {
    setFase('juego');
    iniciarLlamada(0);
  };

  const reiniciar = () => {
    timers.current.forEach(clearTimeout);
    timers.current.clear();
    tiempos.current = [];
    setI(0);
    setVidas(3);
    setPuntos(0);
    setAciertos(0);
    setRacha(0);
    setMejorRacha(0);
    setAtendidas(0);
    setPerdidas(0);
    setErrores(0);
    setPartida((n) => n + 1);
    empezar();
  };

  if (!rondas.length) return <p className="tarjeta text-center font-bold">Esta actividad no tiene rondas configuradas.</p>;

  if (fase === 'inicio')
    return (
      <InicioJuego
        icono={Siren}
        titulo={actividad.titulo || 'Central de emergencias'}
        instruccion={actividad.instruccion || 'Atiende cada llamada, escucha el problema y despacha la unidad correcta antes de que se corte la señal.'}
        color="#dc2626"
        reglas={['3 vidas', `${SEGUNDOS_LLAMADA} s de señal`, 'Rápido = más puntos']}
        onJugar={empezar}
      />
    );

  const medio = tiempoMedio(tiempos.current);

  if (fase === 'fin')
    return (
      <FinJuego
        aciertos={aciertos}
        total={rondas.length}
        puntos={puntos}
        mensaje={
          vidas <= 0
            ? `Turno cerrado: ${atendidas} llamada${atendidas === 1 ? '' : 's'} atendida${atendidas === 1 ? '' : 's'}`
            : `¡Turno completado! ${atendidas} llamadas atendidas${medio ? ` · respuesta media ${medio.toLocaleString('es')} s` : ''}`
        }
        onRepetir={reiniciar}
        onContinuar={() =>
          onComplete({
            aciertos,
            total: rondas.length,
            detalle: { puntos, atendidas, perdidas, erroresProtocolo: errores, mejorRacha, tiempoMedio: medio },
          })
        }
      />
    );

  const enLinea = etapa === 'transcribiendo' || etapa === 'activa';
  const fr = etapa === 'activa' ? (fraccion ?? 1) : etapa === 'perdida' ? 0 : 1;
  const barras = barrasSenal(fr);
  const critico = etapa === 'activa' && fr < 0.3;
  const segundos = Math.ceil(fr * SEGUNDOS_LLAMADA);
  const destino = puntoIncidente(i);
  const ruta = rutaCalles(MAPA.base, destino);
  const visible = textoLlamante.slice(0, etapa === 'sonando' ? 0 : chars);
  const escribiendo = etapa === 'transcribiendo';

  return (
    <div className="tarjeta overflow-hidden" key={partida}>
      <Confetti key={confeti} activo={confeti > 0} />
      <Marcador puntos={puntos} vidas={vidas} combo={racha} progreso={`Llamada ${i + 1}/${rondas.length}`} />

      <div className="cen rounded-3xl bg-[#0b1220] p-3 text-[#e2e8f0] shadow-xl ring-1 ring-[#1e293b] sm:p-4">
        {/* Barra superior de la consola */}
        <div className="mb-3 flex flex-wrap items-center gap-x-3 gap-y-1.5 border-b border-[#1e293b] pb-2.5">
          <span className="flex items-center gap-1.5 text-xs font-black tracking-[.18em] text-[#fca5a5]">
            <Siren className={`size-4 ${enLinea || etapa === 'sonando' ? 'cen-led' : ''}`} aria-hidden="true" /> CENTRAL DE AYUDA
          </span>
          <span className="flex-1" />
          <Led color="#22c55e" encendido={etapa !== 'perdida'} parpadea={etapa === 'sonando'} etiqueta="LÍNEA" />
          <Led color="#22d3ee" etiqueta="GPS" />
          <Led color="#f43f5e" encendido={critico || etapa === 'perdida'} parpadea={critico} etiqueta="ALERTA" />
          <span className="rounded-md bg-[#020617] px-2 py-0.5 font-mono text-sm font-bold text-[#67e8f9] tabular-nums" aria-label={`Hora ${reloj}`}>
            {reloj}
          </span>
        </div>
        <p className="mb-3 text-[11px] font-bold tracking-wider text-[#94a3b8]">
          ATENDIDAS <span className="text-[#e2e8f0] tabular-nums">{atendidas}</span> · PERDIDAS <span className="text-[#e2e8f0] tabular-nums">{perdidas}</span>
          {tiempos.current.length > 0 && (
            <>
              {' '}
              · RESPUESTA MEDIA <span className="text-[#e2e8f0] tabular-nums">{medio.toLocaleString('es')} s</span>
            </>
          )}
        </p>

        <div className="grid gap-3 md:grid-cols-[1.15fr_1fr]">
          {/* Llamada + transcripción */}
          <section className="space-y-3 md:col-start-1 md:row-start-1" aria-label="Llamada en curso">
            <div
              className={`rounded-2xl border-2 p-3 ${
                etapa === 'sonando'
                  ? 'cen-parpadeo border-[#f43f5e] bg-[#2a0f17]'
                  : etapa === 'despachada'
                    ? 'border-[#10b981] bg-[#052e22]'
                    : etapa === 'perdida'
                      ? 'border-[#475569] bg-[#111827]'
                      : critico
                        ? 'border-[#f43f5e] bg-[#111a2e]'
                        : 'border-[#1d4ed8] bg-[#0f1a33]'
              }`}
            >
              <div className="flex items-center gap-3">
                <span
                  className={`flex size-11 shrink-0 items-center justify-center rounded-xl ${etapa === 'sonando' ? 'cen-vibra bg-[#e11d48]' : etapa === 'perdida' ? 'bg-[#334155]' : etapa === 'despachada' ? 'bg-[#047857]' : 'bg-[#1d4ed8]'} text-[#ffffff]`}
                  aria-hidden="true"
                >
                  {etapa === 'sonando' ? <PhoneIncoming className="size-6" /> : etapa === 'perdida' ? <PhoneOff className="size-6" /> : <PhoneCall className="size-6" />}
                </span>
                <div className="min-w-0 flex-1">
                  <p className="text-[11px] font-black tracking-wider text-[#94a3b8]">
                    {etapa === 'sonando' ? 'LLAMADA ENTRANTE' : etapa === 'despachada' ? 'UNIDAD EN CAMINO' : etapa === 'perdida' ? 'LLAMADA PERDIDA' : 'EN LÍNEA'} · LÍNEA {llamada.linea}
                    {rellamada && <span className="ml-1.5 rounded bg-[#f59e0b] px-1.5 py-px text-[10px] text-[#1c1917]">RELLAMADA</span>}
                  </p>
                  <p className="truncate text-base font-black text-[#f8fafc]">{llamada.llamante}</p>
                  <p className="flex items-center gap-1 truncate text-xs font-bold text-[#cbd5e1]">
                    <MapPin className="size-3.5 shrink-0" aria-hidden="true" /> {llamada.ubicacion}
                  </p>
                </div>
                {etapa === 'sonando' && (
                  <Boton variante="exito" onClick={contestar} className="shrink-0" autoFocus={!tactil}>
                    <PhoneCall className="size-5" aria-hidden="true" /> Contestar
                  </Boton>
                )}
              </div>

              {etapa !== 'sonando' && (
                <div className="mt-3 flex items-center gap-3">
                  {/* Onda de audio */}
                  <div className="flex h-8 flex-1 items-center gap-[3px]" aria-hidden="true">
                    {Array.from({ length: 22 }, (_, k) => (
                      <span
                        key={k}
                        className={`w-1 flex-1 rounded-full ${enLinea ? 'cen-onda' : ''}`}
                        style={{
                          height: enLinea ? `${30 + ((k * 37) % 70)}%` : '12%',
                          background: critico ? '#fb7185' : '#22d3ee',
                          animationDelay: `${(k * 0.07) % 0.6}s`,
                          opacity: etapa === 'perdida' ? 0.35 : 1,
                        }}
                      />
                    ))}
                  </div>
                  {/* Señal */}
                  <div className="flex items-end gap-0.5" aria-label={`Señal: ${barras} de 4 barras, ${segundos} segundos`} role="img">
                    {[1, 2, 3, 4].map((b) => (
                      <span
                        key={b}
                        className="w-1.5 rounded-sm"
                        style={{ height: 6 + b * 5, background: b <= barras ? (critico ? '#fb7185' : '#4ade80') : '#334155' }}
                      />
                    ))}
                  </div>
                  <span className={`w-9 text-right font-mono text-sm font-bold tabular-nums ${critico ? 'text-[#fda4af]' : 'text-[#cbd5e1]'}`} aria-hidden="true">
                    {segundos}s
                  </span>
                </div>
              )}
              {etapa !== 'sonando' && (
                <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-[#1e293b]" aria-hidden="true">
                  <div
                    className="h-full rounded-full"
                    style={{ width: `${fr * 100}%`, background: critico ? '#f43f5e' : '#22c55e', transition: reducido ? 'none' : 'width .15s linear' }}
                  />
                </div>
              )}
            </div>

            {/* Transcripción en vivo */}
            <div className="rounded-2xl border border-[#1e293b] bg-[#020617] p-3 font-mono text-[14px] leading-relaxed">
              <div className="mb-1.5 flex items-center justify-between gap-2">
                <p className="flex items-center gap-1.5 text-[11px] font-black tracking-wider text-[#94a3b8]">
                  <Radio className="size-3.5" aria-hidden="true" /> TRANSCRIPCIÓN {escribiendo && <span className="cen-led text-[#f87171]">● REC</span>}
                </p>
                {etapa !== 'sonando' && <BotonEscuchar texto={textoLlamante} etiqueta="Escuchar la llamada" />}
              </div>
              {etapa === 'sonando' ? (
                <p className="text-[#94a3b8]">Esperando a que se conteste la llamada…</p>
              ) : (
                <>
                  <p className="text-[#67e8f9]">
                    <span className="font-black">CENTRAL:</span> {LINEA_CENTRAL}
                  </p>
                  <p className="mt-1 text-[#f1f5f9]" aria-hidden="true">
                    <span className="font-black text-[#fcd34d]">{llamada.llamante.toUpperCase()}:</span> {visible}
                    {escribiendo && <span className="cen-cursor ml-0.5 inline-block h-4 w-2 translate-y-0.5 bg-[#f1f5f9]" />}
                  </p>
                  <p className="sr-only" aria-live="polite">
                    {llamada.llamante}: {textoLlamante}
                  </p>
                </>
              )}
            </div>
          </section>

          {/* Panel de protocolos */}
          <section className="md:col-start-2 md:row-span-2 md:row-start-1" aria-label="Panel de protocolos">
            <p className="mb-2 flex items-center justify-between text-[11px] font-black tracking-wider text-[#94a3b8]">
              <span>PROTOCOLOS · DESPACHAR UNIDAD</span>
              {!tactil && (
                <span className="flex items-center gap-1">
                  <Keyboard className="size-3.5" aria-hidden="true" /> 1-4 / A-D
                </span>
              )}
            </p>
            <div className="grid gap-2">
              {orden.map((idx, pos) => {
                const descartada = descartadas.includes(pos);
                const ok = elegida === pos;
                const bloqueada = !enLinea || descartada;
                return (
                  <button
                    key={`${i}-${partida}-${idx}`}
                    type="button"
                    onClick={() => despachar(pos)}
                    disabled={bloqueada && !ok}
                    aria-disabled={bloqueada}
                    aria-keyshortcuts={`${pos + 1} ${LETRAS[pos]}`}
                    className={`cen-boton flex min-h-14 w-full items-center gap-3 rounded-2xl border-2 px-3 py-2.5 text-left transition active:scale-[.98] ${
                      ok
                        ? 'border-[#34d399] bg-[#047857] text-[#ffffff]'
                        : descartada
                          ? 'border-[#7f1d1d] bg-[#1c1015] text-[#94a3b8] line-through'
                          : 'border-[#2c4a7a] bg-[#13213d] text-[#f1f5f9] hover:border-[#22d3ee] hover:bg-[#172a4d]'
                    } ${!enLinea && !ok ? 'opacity-60' : ''} ${mal?.pos === pos ? 'cen-sacude' : ''}`}
                  >
                    <span className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-[#020617] text-xl" aria-hidden="true">
                      {iconoUnidad(ronda, pos)}
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className={`block text-[11px] font-black tracking-wider ${ok ? 'text-[#d1fae5]' : descartada ? 'text-[#fca5a5]' : 'text-[#67e8f9]'}`}>
                        {codigoUnidad(pos)} · TECLA {pos + 1}
                        {descartada && ' · DESCARTADO'}
                      </span>
                      <span className="block text-[15px] leading-snug font-bold break-words">{ronda.opciones[idx]}</span>
                    </span>
                  </button>
                );
              })}
            </div>
            {etapa === 'sonando' && <p className="mt-2 text-xs font-bold text-[#94a3b8]">Contesta la llamada para activar los protocolos.</p>}
          </section>

          {/* Mapa esquemático */}
          <section className="md:col-start-1 md:row-start-2" aria-label="Mapa de la zona">
            <svg
              viewBox={`0 0 ${MAPA.ancho} ${MAPA.alto}`}
              className="block max-h-56 w-full [@media(max-height:820px)]:max-h-36 rounded-2xl border border-[#1e293b] bg-[#0a1628]"
              role="img"
              aria-label={`Mapa: base de unidades e incidente en ${llamada.ubicacion}${etapa === 'despachada' ? '. Unidad en camino.' : '.'}`}
            >
              {/* Parque y río */}
              <rect x="168" y="168" width="64" height="64" rx="6" fill="#14532d" opacity=".55" />
              <path d="M0 22 C70 40 110 4 180 24 S290 30 320 12" stroke="#1e40af" strokeWidth="9" fill="none" opacity=".6" />
              {/* Calles */}
              {Array.from({ length: MAPA.ancho / MAPA.paso + 1 }, (_, k) => (
                <line key={`v${k}`} x1={k * MAPA.paso} y1="0" x2={k * MAPA.paso} y2={MAPA.alto} stroke="#1e3a5f" strokeWidth="7" />
              ))}
              {Array.from({ length: MAPA.alto / MAPA.paso + 1 }, (_, k) => (
                <line key={`h${k}`} x1="0" y1={k * MAPA.paso} x2={MAPA.ancho} y2={k * MAPA.paso} stroke="#1e3a5f" strokeWidth="7" />
              ))}
              {Array.from({ length: MAPA.alto / MAPA.paso + 1 }, (_, k) => (
                <line key={`hc${k}`} x1="0" y1={k * MAPA.paso} x2={MAPA.ancho} y2={k * MAPA.paso} stroke="#335c8a" strokeWidth="1" strokeDasharray="4 6" />
              ))}

              {/* Ruta de la unidad */}
              {etapa === 'despachada' && (
                <g key={`ruta-${i}-${atendidas}`}>
                  <path d={ruta} stroke="#22d3ee" strokeOpacity=".25" strokeWidth="10" fill="none" strokeLinecap="round" strokeLinejoin="round" />
                  <path
                    d={ruta}
                    pathLength="1"
                    stroke="#22d3ee"
                    strokeWidth="4"
                    fill="none"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    strokeDasharray="1"
                    className={reducido ? '' : 'cen-ruta'}
                  />
                  {reducido ? (
                    <circle cx={destino.x} cy={destino.y} r="7" fill="#fde047" stroke="#0b1220" strokeWidth="2" />
                  ) : (
                    <circle r="7" fill="#fde047" stroke="#0b1220" strokeWidth="2">
                      <animateMotion dur="1.4s" fill="freeze" path={ruta} />
                    </circle>
                  )}
                </g>
              )}

              {/* Base */}
              <g transform={`translate(${MAPA.base.x} ${MAPA.base.y})`}>
                <rect x="-17" y="-13" width="34" height="26" rx="6" fill="#1d4ed8" stroke="#93c5fd" strokeWidth="2" />
                <text y="1" textAnchor="middle" dominantBaseline="central" fontSize="10" fontWeight="900" fill="#ffffff">
                  BASE
                </text>
              </g>

              {/* Incidente */}
              {etapa !== 'sonando' && (
                <g transform={`translate(${destino.x} ${destino.y})`}>
                  {etapa !== 'despachada' && !reducido && <circle r="10" fill="none" stroke="#f43f5e" strokeWidth="3" className="cen-pulso" />}
                  <circle r="9" fill={etapa === 'despachada' ? '#10b981' : '#e11d48'} stroke="#ffffff" strokeWidth="2" />
                  <text y="1" textAnchor="middle" dominantBaseline="central" fontSize="11" fontWeight="900" fill="#ffffff">
                    {etapa === 'despachada' ? '✓' : '!'}
                  </text>
                </g>
              )}
              <text x="8" y={MAPA.alto - 8} fontSize="9" fontWeight="800" fill="#94a3b8" letterSpacing="1">
                ZONA DE COBERTURA · {llamada.ubicacion.toUpperCase()}
              </text>
            </svg>
          </section>
        </div>
      </div>

      <div className="mt-3 flex flex-wrap items-center justify-center gap-2 text-xs font-bold">
        {racha > 1 && (
          <span key={racha} className="chip animate-pop bg-orange-100 text-orange-800">
            <Flame className="size-4" aria-hidden="true" /> ¡{racha} seguidas!
          </span>
        )}
      </div>

      <p
        role="status"
        aria-live="assertive"
        className={`mt-2 min-h-7 text-center text-lg font-black ${aviso?.tipo === 'ok' ? 'text-emerald-600' : aviso?.tipo === 'mal' ? 'text-rose-600' : 'text-suave'}`}
      >
        {aviso?.texto || (etapa === 'sonando' ? '¡Entra una llamada! Contesta.' : enLinea ? 'Despacha la unidad correcta antes de que se corte.' : '')}
      </p>

      <style>{`
        @keyframes cen-led { 0%, 100% { opacity: 1 } 50% { opacity: .25 } }
        .cen-led { animation: cen-led .8s steps(2, jump-none) infinite }
        @keyframes cen-parpadeo { 0%, 100% { box-shadow: 0 0 0 0 rgba(244, 63, 94, .55) } 50% { box-shadow: 0 0 0 8px rgba(244, 63, 94, 0) } }
        .cen-parpadeo { animation: cen-parpadeo .7s ease-in-out infinite }
        @keyframes cen-vibra { 0%, 100% { transform: rotate(0) } 20% { transform: rotate(-14deg) } 40% { transform: rotate(12deg) } 60% { transform: rotate(-8deg) } 80% { transform: rotate(6deg) } }
        .cen-vibra { animation: cen-vibra .5s ease-in-out infinite }
        @keyframes cen-onda { 0%, 100% { transform: scaleY(.35) } 50% { transform: scaleY(1) } }
        .cen-onda { animation: cen-onda .6s ease-in-out infinite; transform-origin: center }
        @keyframes cen-cursor { 50% { opacity: 0 } }
        .cen-cursor { animation: cen-cursor .8s steps(1) infinite }
        @keyframes cen-ruta { from { stroke-dashoffset: 1 } to { stroke-dashoffset: 0 } }
        .cen-ruta { stroke-dashoffset: 1; animation: cen-ruta 1.4s ease-in-out forwards }
        @keyframes cen-pulso { from { r: 9px; opacity: .9 } to { r: 24px; opacity: 0 } }
        .cen-pulso { animation: cen-pulso 1.2s ease-out infinite }
        @keyframes cen-sacude { 0%, 100% { transform: translateX(0) } 25% { transform: translateX(-7px) } 50% { transform: translateX(6px) } 75% { transform: translateX(-3px) } }
        .cen-sacude { animation: cen-sacude .4s ease-in-out }
        .cen-boton:focus-visible { outline: 3px solid #facc15; outline-offset: 2px }
        @media (prefers-reduced-motion: reduce) {
          .cen-led, .cen-parpadeo, .cen-vibra, .cen-onda, .cen-cursor, .cen-ruta, .cen-pulso, .cen-sacude { animation: none }
          .cen-ruta { stroke-dashoffset: 0 }
        }
      `}</style>
    </div>
  );
}
