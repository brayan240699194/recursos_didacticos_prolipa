import { useEffect, useMemo, useRef, useState } from 'react';
import { Flame, Grab, PackageCheck } from 'lucide-react';
import { BotonEscuchar } from '../../ui/componentes/Comunes.jsx';
import Confetti from '../../ui/componentes/Confetti.jsx';
import { sonar, vibrar } from '../../ui/sonido.js';
import { Chispas, FinJuego, Marcador } from '../games/comun.jsx';
import { cssMarcoInfantil, PALETAS } from '../games/marcoInfantil.js';
import ModoCamara, { BotonCambiarModo, Escenario } from './Escenario.jsx';
import { aciertosNetos, puntosAcierto, rapidezDe } from '../../dominio/camara/puntuacion.js';
import { mezclar } from '../../dominio/comun/utilidades.js';

// Clasifica con la pinza
// Junta pulgar e índice sobre una tarjeta (o mantenla presionada), llévala a su caja y suéltala.
//
// { tipo: "camara-clasificar", titulo, instruccion?, categorias: [{ id, nombre, icono }], elementos: [{ texto, icono, categoria }] }
//
// Vidas: 3. Soltar una tarjeta en la caja equivocada quita una vida (soltarla fuera de las cajas no
// cuenta: solo vuelve a su sitio). Con 0 vidas termina la partida.
// aciertos = tarjetas bien clasificadas − intentos equivocados (si se completa todo es lo mismo que
// antes: n − errores); total = número de elementos.

const AGARRE = 0.18; // distancia máxima (fracción del ancho) para agarrar una tarjeta
const SEG_REFERENCIA = 8; // clasificar antes de esto (desde la anterior) da bonus por rapidez
const COLOR = '#0d9488';
const COLOR_CAJA = ['#7c3aed', '#0891b2', '#ea580c', '#db2777', '#16a34a', '#2563eb'];

function Juego({ actividad, camara, pasarATocar, volver, onComplete, onRepetir }) {
  const cats = actividad.categorias || [];
  const elementos = useMemo(() => mezclar((actividad.elementos || []).map((e, id) => ({ ...e, id }))), [actividad]);
  const n = elementos.length;
  // posiciones base: cajas arriba, tarjetas abajo
  const cajas = cats.map((c, k) => ({ ...c, x: (k + 0.5) / cats.length, y: 0.26, color: COLOR_CAJA[k % COLOR_CAJA.length] }));
  const porFila = n > 2 ? Math.ceil(n / 2) : n; // tarjetas por fila: 2 filas desde 3 tarjetas, para que las grandes no se monten
  const inicial = [];
  elementos.forEach((e, k) => {
    const fila = n > 2 ? k % 2 : 0;
    const col = n > 2 ? Math.floor(k / 2) : k;
    inicial[e.id] = { x: (col + 0.5) / porFila, y: n > 2 ? 0.66 + fila * 0.18 : 0.78 }; // indexado por id
  });
  const [fase, setFase] = useState('juego'); // juego | fin
  const [pos, setPos] = useState(inicial);
  const [puestos, setPuestos] = useState({}); // id -> categoria
  const [agarrado, setAgarrado] = useState(null);
  const [sobre, setSobre] = useState(null); // caja bajo la tarjeta agarrada
  const [vidas, setVidas] = useState(3);
  const [puntos, setPuntos] = useState(0);
  const [racha, setRacha] = useState(0);
  const [mejorRacha, setMejorRacha] = useState(0);
  const [errores, setErrores] = useState(0);
  const [aviso, setAviso] = useState(null); // { tipo: 'ok' | 'mal', texto }
  const [efecto, setEfecto] = useState(null); // { id, caja, ok, texto }
  const [rebota, setRebota] = useState(null); // { id: elemento, n }
  const [confeti, setConfeti] = useState(0);
  const cursorRef = useRef(null);
  const camEstado = useRef('inactivo');
  const st = useRef({ agarrado: null, pinchAntes: false, puestos: {}, pos: inicial, sobre: null, vidas: 3, racha: 0, tUltimo: null, fin: false });
  // Fluidez: la tarjeta que se arrastra se mueve directo en su nodo; React no redibuja en cada cuadro.
  const nodos = useRef({});

  const colocados = Object.keys(puestos).length;

  useEffect(() => {
    if (fase !== 'juego') return undefined;
    let id;
    const cajaBajo = (cx, cy) => cajas.find((b) => Math.abs(b.x - cx) < 0.5 / cats.length && cy < 0.5);
    const volverASitio = (eid) => {
      const s = st.current;
      s.pos = s.pos.map((p, k) => (k === eid ? inicial[k] : p));
      setPos(s.pos);
    };
    const bucle = (t) => {
      id = requestAnimationFrame(bucle);
      const c = cursorRef.current?.current;
      const s = st.current;
      if (!c || s.fin) return;
      // Mientras la cámara se prepara, el reloj de rapidez no corre
      if (s.tUltimo == null || (camara && camEstado.current !== 'activo')) s.tUltimo = t;
      const cx = c.sx ?? c.x;
      const cy = c.sy ?? c.y;
      const pinza = c.visible && c.pinch;
      if (pinza && !s.pinchAntes && s.agarrado == null) {
        // empezar a agarrar la tarjeta más cercana
        let mejor = null;
        let md = AGARRE;
        elementos.forEach((e) => {
          if (s.puestos[e.id]) return;
          const d = Math.hypot((s.pos[e.id].x - cx) * 4, (s.pos[e.id].y - cy) * 3) / 4;
          if (d < md) {
            md = d;
            mejor = e.id;
          }
        });
        if (mejor != null) {
          s.agarrado = mejor;
          setAgarrado(mejor);
          sonar('click');
          vibrar(40);
        }
      }
      if (s.agarrado != null && pinza) {
        s.pos = s.pos.map((p, k) => (k === s.agarrado ? { x: cx, y: cy } : p));
        const nodo = nodos.current[s.agarrado];
        if (nodo) {
          nodo.style.left = `${cx * 100}%`;
          nodo.style.top = `${cy * 100}%`;
        }
        const b = cajaBajo(cx, cy)?.id ?? null;
        if (b !== s.sobre) {
          s.sobre = b;
          setSobre(b);
        }
      }
      if (s.agarrado != null && !pinza) {
        // soltar: ¿sobre una caja?
        const e = elementos.find((x) => x.id === s.agarrado);
        const caja = cajaBajo(cx, cy);
        if (caja) {
          if (caja.id === e.categoria) {
            s.racha += 1;
            const r = s.racha;
            const ganados = puntosAcierto({ base: 100, rapidez: rapidezDe((t - s.tUltimo) / 1000, SEG_REFERENCIA), racha: r });
            s.tUltimo = t;
            sonar(r >= 3 ? 'racha' : 'correcto');
            vibrar([90, 60, 160]);
            s.puestos = { ...s.puestos, [e.id]: caja.id };
            setPuestos(s.puestos);
            setPuntos((p) => p + ganados);
            setRacha(r);
            setMejorRacha((m) => Math.max(m, r));
            setEfecto({ id: t, caja: caja.id, ok: true, texto: '¡Bien!' });
            setAviso({ tipo: 'ok', texto: `¡«${e.texto}» va en «${caja.nombre}»!${r > 1 ? ` · racha ×${r}` : ''}` });
            if (Object.keys(s.puestos).length === n) {
              s.fin = true;
              setConfeti((x) => x + 1);
              setTimeout(() => setFase('fin'), 1000);
            } else if (r % 3 === 0) setConfeti((x) => x + 1);
          } else {
            s.racha = 0;
            s.vidas -= 1;
            const v = s.vidas;
            sonar('incorrecto');
            vibrar([100, 50, 100]);
            setErrores((x) => x + 1);
            setVidas(v);
            setRacha(0);
            setEfecto({ id: t, caja: caja.id, ok: false });
            setRebota({ id: e.id, n: t });
            setAviso({
              tipo: 'mal',
              texto: v > 0 ? `«${e.texto}» no va en «${caja.nombre}». ¡Inténtalo otra vez! Te ${v === 1 ? 'queda 1 vida' : `quedan ${v} vidas`}.` : `«${e.texto}» no va en «${caja.nombre}». ¡Se acabaron las vidas!`,
            });
            volverASitio(e.id);
            if (v <= 0) {
              s.fin = true;
              setTimeout(() => setFase('fin'), 1200);
            }
          }
        } else {
          volverASitio(e.id);
        }
        s.agarrado = null;
        s.sobre = null;
        setAgarrado(null);
        setSobre(null);
      }
      s.pinchAntes = pinza;
    };
    id = requestAnimationFrame(bucle);
    return () => cancelAnimationFrame(id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [fase]);

  if (cats.length < 2 || !n) return <p className="tarjeta text-center font-bold">Esta actividad no tiene categorías o elementos configurados.</p>;

  if (fase === 'fin') {
    const aciertos = aciertosNetos(colocados, errores);
    return (
      <FinJuego
        aciertos={aciertos}
        total={n}
        puntos={puntos}
        mensaje={
          vidas <= 0
            ? '¡Se acabaron las vidas!'
            : errores === 0
              ? '¡Todo clasificado y sin errores!'
              : `¡Todo clasificado! ${errores === 1 ? '1 intento equivocado' : `${errores} intentos equivocados`}.`
        }
        onRepetir={onRepetir}
        onContinuar={() =>
          onComplete({ aciertos, total: n, detalle: { puntos, mejorRacha, errores, clasificados: colocados, vidas, modo: camara ? 'camara' : 'toque' } })
        }
      />
    );
  }

  const instruccion = actividad.instruccion || 'Agarra cada objeto y suéltalo en su caja.';

  return (
    <div className="tarjeta ki-clasificar overflow-hidden">
      <Confetti key={confeti} activo={confeti > 0} />
      <Marcador puntos={puntos} vidas={vidas} combo={racha} progreso={`${colocados}/${n}`} />

      <div className="mb-3 flex flex-wrap items-center gap-2 text-xs font-bold">
        <span className="chip bg-teal-100 text-teal-800" aria-label={`${colocados} de ${n} clasificados`}>
          <PackageCheck className="size-4" aria-hidden="true" /> {colocados} de {n}
        </span>
        {racha > 1 && (
          <span key={racha} className="chip animate-pop bg-orange-100 text-orange-800">
            <Flame className="size-4" aria-hidden="true" /> ¡{racha} seguidos!
          </span>
        )}
        <span className="flex-1" />
        <BotonCambiarModo onConfirmar={volver} />
      </div>

      <div className="ki-consigna cp-entra mb-3 flex items-center gap-2">
        <BotonEscuchar texto={instruccion} etiqueta="Escuchar instrucciones" />
        <h2 className="flex-1 text-lg leading-snug font-black sm:text-xl">{instruccion}</h2>
      </div>

      <Escenario
        camara={camara}
        onSinCamara={pasarATocar}
        onEstado={(e) => (camEstado.current = e)}
        claseEscena="escenario esc-ancha [--ratio:1.333] [--max:42rem] [--reservado:21rem]"
      >
        {(c) => {
          cursorRef.current = c;
          return (
            <>
              {cajas.map((b) => {
                const dentro = elementos.filter((e) => puestos[e.id] === b.id);
                const fx = efecto?.caja === b.id ? efecto : null;
                const activa = sobre === b.id;
                const muchos = dentro.length > 3; // con varios objetos dentro, el ícono y los objetos se achican para caber
                return (
                  <div
                    key={b.id}
                    className="cp-caja-entra pointer-events-none absolute"
                    style={{ left: `${(b.x - 0.45 / cats.length) * 100}%`, top: '4%', width: `${(0.9 / cats.length) * 100}%`, height: '40%' }}
                  >
                    {/* La clave cambia con cada efecto (vuelve a animar). Debe ser distinta de la de Chispas: dos hermanos
                        con la misma clave hacían que React dejara copias viejas de la caja apiladas debajo. */}
                    <div
                      key={`caja-${fx?.id ?? 0}`}
                      className={`cp-caja flex size-full flex-col items-center justify-center overflow-hidden rounded-2xl border-4 border-dashed p-1 text-center font-black text-[#1e293b] transition-[background-color,transform] duration-150 ${
                        fx ? (fx.ok ? 'cp-bien' : 'cp-mal') : ''
                      } ${activa ? 'scale-105' : ''}`}
                      style={{
                        borderColor: fx && !fx.ok ? '#dc2626' : b.color,
                        background: activa ? `color-mix(in srgb, ${b.color} 28%, #ffffff)` : 'rgba(255,255,255,.78)',
                        boxShadow: activa ? `0 0 0 4px ${b.color}55, 0 8px 18px ${b.color}55` : 'none',
                      }}
                    >
                      <span className={`${muchos ? 'text-[length:clamp(1.2rem,calc(4.5*var(--u)),2.4rem)]' : 'text-[length:clamp(1.8rem,calc(7*var(--u)),3.5rem)]'} leading-none`}>{b.icono}</span>
                      <span className="text-[length:clamp(.8rem,calc(2.6*var(--u)),1.4rem)]">{b.nombre}</span>
                      {dentro.length > 0 && (
                        <span
                          className={`mt-1 flex max-w-full flex-wrap justify-center gap-0.5 leading-none ${muchos ? 'text-[length:clamp(.8rem,calc(2.2*var(--u)),1.3rem)]' : 'text-[length:clamp(1rem,calc(3*var(--u)),1.8rem)]'}`}
                          aria-label={`${dentro.length} dentro`}
                        >
                          {dentro.map((e) => (
                            <span key={e.id} className="cp-cae" title={e.texto}>
                              {e.icono || '✔'}
                            </span>
                          ))}
                        </span>
                      )}
                    </div>
                    {fx?.ok && <Chispas key={`chispa-${fx.id}`} x="50%" y="55%" color={b.color} texto={fx.texto} />}
                  </div>
                );
              })}
              {elementos.map((e) => {
                if (puestos[e.id]) return null;
                const p = st.current.pos[e.id] || pos[e.id]; // la posición viva (también mientras se arrastra)
                const enMano = agarrado === e.id;
                return (
                  <div
                    key={e.id}
                    ref={(n) => {
                      if (n) nodos.current[e.id] = n;
                      else delete nodos.current[e.id];
                    }}
                    className={`pointer-events-none absolute w-max ${enMano ? 'z-20' : 'z-10'}`}
                    style={{ left: `${p.x * 100}%`, top: `${p.y * 100}%`, transform: 'translate(-50%,-50%)', maxWidth: `${Math.min(46, 92 / porFila)}%` }}
                  >
                    <div
                      key={rebota?.id === e.id ? rebota.n : 'q'}
                      className={`cp-tarjeta flex min-h-[clamp(3rem,calc(8*var(--u)),5rem)] items-center gap-[calc(1*var(--u))] rounded-xl border-2 bg-[#ffffff] px-[calc(2*var(--u))] py-[calc(1*var(--u))] text-[length:clamp(.95rem,calc(3*var(--u)),1.7rem)] leading-tight font-extrabold text-[#1e293b] shadow-lg transition-transform ${
                        enMano ? 'scale-110 rotate-[-3deg] border-emerald-500 shadow-2xl ring-4 ring-emerald-400' : 'border-[#cbd5e1]'
                      } ${rebota?.id === e.id ? 'cp-sacude' : ''}`}
                    >
                      {e.icono && <span aria-hidden="true">{e.icono}</span>}
                      <span>{e.texto}</span>
                      {!enMano && <Grab className="size-[1.1em] text-[#64748b]" aria-hidden="true" />}
                    </div>
                  </div>
                );
              })}
            </>
          );
        }}
      </Escenario>

      <p
        role="status"
        aria-live="assertive"
        className={`mt-3 min-h-7 text-center text-lg font-black ${aviso?.tipo === 'ok' ? 'text-emerald-600' : aviso?.tipo === 'mal' ? 'text-rose-600' : 'text-suave'}`}
      >
        {aviso?.texto ||
          (camara
            ? 'Junta pulgar e índice sobre una tarjeta, muévela a su caja y abre los dedos para soltarla.'
            : 'Mantén presionada una tarjeta, arrástrala a su caja y suéltala.')}
      </p>
      <p className="sr-only">
        Cajas: {cats.map((b) => b.nombre).join(', ')}. Tarjetas por clasificar: {elementos.filter((e) => !puestos[e.id]).map((e) => e.texto).join(', ') || 'ninguna'}.
      </p>

      <style>{`
        @keyframes cp-bien { 0% { transform: scale(1) } 40% { transform: scale(1.08) } 100% { transform: scale(1) } }
        .cp-bien { animation: cp-bien .4s cubic-bezier(.34,1.56,.64,1) }
        @keyframes cp-mal { 0%,100% { transform: translateX(0) } 20% { transform: translateX(-6px) } 45% { transform: translateX(5px) } 70% { transform: translateX(-3px) } }
        .cp-mal { animation: cp-mal .45s ease-in-out }
        .cp-sacude { animation: cp-mal .45s ease-in-out }
        @keyframes cp-cae { from { transform: translateY(-14px) scale(.4); opacity: 0 } to { transform: none; opacity: 1 } }
        .cp-cae { display: inline-block; animation: cp-cae .45s cubic-bezier(.34,1.56,.64,1) backwards }
        @keyframes cp-entra { from { opacity: 0; transform: translateY(-14px) scale(.94) } 70% { opacity: 1; transform: translateY(2px) scale(1.02) } to { opacity: 1; transform: none } }
        .cp-entra { animation: cp-entra .5s cubic-bezier(.34,1.56,.64,1) backwards }
        @keyframes cp-pop { from { opacity: 0; transform: scale(.6) translateY(14px) } 70% { opacity: 1; transform: scale(1.06) } to { opacity: 1; transform: none } }
        .cp-caja-entra { animation: cp-pop .5s cubic-bezier(.34,1.56,.64,1) backwards }
        .cp-caja-entra + .cp-caja-entra { animation-delay: .08s } .cp-caja-entra + .cp-caja-entra + .cp-caja-entra { animation-delay: .16s } .cp-caja-entra + .cp-caja-entra + .cp-caja-entra + .cp-caja-entra { animation-delay: .24s }
        /* Estilo infantil (violeta): tarjeta, consigna en cinta, chips amarillos, escena lila y tarjetas de colores con sombra sólida. */
        ${cssMarcoInfantil('ki-clasificar', PALETAS.violeta)}
        .ki-clasificar .escenario > .bg-gradient-to-br { background: linear-gradient(160deg, #ede9fe 0%, #fae8ff 55%, #fef9c3 100%); }
        .tarjeta.ki-clasificar > div > button.chip { background: var(--color-superficie); color: var(--color-tinta); box-shadow: inset 0 0 0 2px #c4b5fd, 0 7px 16px -5px #c4b5fd; }
        .tarjeta.ki-clasificar > div > button.chip.bg-amber-100 { background: #fff; color: #3730a3; box-shadow: inset 0 0 0 2px #c7d2fe, 0 7px 16px -5px #a5b4fc; }
        .ki-clasificar .cp-caja { border-radius: 1.3rem; }
        .ki-clasificar .cp-tarjeta { border-radius: .9rem; animation: cp-pop .45s cubic-bezier(.34,1.56,.64,1) backwards; }
        .ki-clasificar .cp-tarjeta:not(.ring-4) { border: 2px solid #a78bfa; box-shadow: 0 9px 20px -7px #7c3aed; }
        .ki-clasificar .cp-tarjeta.cp-sacude { animation: cp-mal .45s ease-in-out; }
        @media (prefers-reduced-motion: reduce) { .cp-bien, .cp-mal, .cp-sacude, .cp-cae, .cp-entra, .cp-caja-entra, .ki-clasificar .cp-tarjeta, .ki-clasificar .cp-tarjeta.cp-sacude { animation: none } }
      `}</style>
    </div>
  );
}

export default function ClasificarPinza({ actividad, onComplete }) {
  const [partida, setPartida] = useState(0);
  return (
    <ModoCamara
      actividad={actividad}
      etiqueta="Clasifica con la pinza"
      instruccion={actividad.instruccion || 'Agarra cada objeto y suéltalo en su caja.'}
      icono={Grab}
      color={COLOR}
      reglas={['3 vidas', 'Rapidez = más puntos', 'Racha = combo']}
      sinTarjeta
    >
      {(p) => <Juego key={partida} actividad={actividad} onComplete={onComplete} onRepetir={() => setPartida((n) => n + 1)} {...p} />}
    </ModoCamara>
  );
}
