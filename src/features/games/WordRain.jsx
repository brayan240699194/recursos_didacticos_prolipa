import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { CloudRain, Flame, Keyboard, Target } from 'lucide-react';
import { BotonEscuchar } from '../../ui/componentes/Comunes.jsx';
import Confetti from '../../ui/componentes/Confetti.jsx';
import { sonar } from '../../ui/sonido.js';
import { Chispas, FinJuego, InicioJuego, Marcador } from './comun.jsx';
import { mezclar } from '../../dominio/comun/utilidades.js';

// Lluvia de palabras: caen tarjetas; atrapa (toca) solo las correctas antes de que lleguen al suelo.
// Tocar una incorrecta o dejar caer una correcta cuesta una vida (3 vidas).
// Puntos: base + bonus por atraparla alta (rapidez) + racha. La lluvia acelera un poco con cada acierto.
// En PC cada tarjeta muestra una tecla (1-4) para atraparla con el teclado.
// { tipo: "atrapar", titulo, objetivo: "Atrapa las palabras bien escritas", correctos: [...], incorrectos: [...],
//   meta?: 8, velocidad?: 1 (más alto = más rápido) }
// La caída usa animación CSS (no JavaScript cuadro a cuadro): fluida incluso en equipos modestos.
const MAX_VIVAS = 4;

const esTactil = () =>
  typeof window !== 'undefined' && (window.matchMedia?.('(any-pointer: coarse)').matches || (navigator.maxTouchPoints || 0) > 0);

function vibrar(patron) {
  try {
    if (typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') navigator.vibrate(patron);
  } catch {
    /* sin vibración */
  }
}

export default function WordRain({ actividad, onComplete }) {
  const meta = Math.min(actividad.meta ?? 8, actividad.correctos.length * 2);
  const velocidad = actividad.velocidad ?? 1;
  const tactil = useMemo(esTactil, []);
  const [fase, setFase] = useState('inicio');
  const [items, setItems] = useState([]); // { id, texto, ok, x, dur, estado, tecla }
  const [vidas, setVidas] = useState(3);
  const [puntos, setPuntos] = useState(0);
  const [combo, setCombo] = useState(0);
  const [mejorRacha, setMejorRacha] = useState(0);
  const [atrapadas, setAtrapadas] = useState(0);
  const [errores, setErrores] = useState(0);
  const [escapadas, setEscapadas] = useState(0);
  const [chispa, setChispa] = useState(null);
  const [aviso, setAviso] = useState(null); // { tipo: 'ok' | 'mal', texto, id }
  const [golpe, setGolpe] = useState(0); // destello rojo al fallar
  const [confeti, setConfeti] = useState(0);
  const [alto, setAlto] = useState(420);
  const bolsaRef = useRef([]);
  const idRef = useRef(0);
  const zonaRef = useRef(null);
  const vidasRef = useRef(3);
  vidasRef.current = vidas;

  // Ritmo: acelera un 4 % por cada palabra atrapada (hasta +40 %)
  const ritmo = velocidad * (1 + Math.min(10, atrapadas) * 0.04);

  // Alto real del área (proporción fija vía .escenario): la caída recorre todo el alto
  useEffect(() => {
    if (fase !== 'juego' || !zonaRef.current || typeof ResizeObserver === 'undefined') return undefined;
    const ro = new ResizeObserver(([e]) => setAlto(Math.round(e.contentRect.height)));
    ro.observe(zonaRef.current);
    return () => ro.disconnect();
  }, [fase]);

  const siguiente = useCallback(() => {
    if (!bolsaRef.current.length)
      bolsaRef.current = mezclar([...actividad.correctos.map((t) => ({ texto: t, ok: true })), ...actividad.incorrectos.map((t) => ({ texto: t, ok: false }))]);
    return bolsaRef.current.pop();
  }, [actividad.correctos, actividad.incorrectos]);

  // Generador de tarjetas
  useEffect(() => {
    if (fase !== 'juego') return undefined;
    const intervalo = Math.max(650, 1300 / ritmo);
    const id = setInterval(() => {
      setItems((lista) => {
        const vivas = lista.filter((x) => x.estado === 'cayendo');
        if (vivas.length >= MAX_VIVAS) return lista;
        const usadas = new Set(vivas.map((x) => x.tecla));
        const tecla = [1, 2, 3, 4].find((t) => !usadas.has(t));
        const nuevo = siguiente();
        return [
          ...lista.filter((x) => x.estado === 'cayendo' || Date.now() - x.t < 700),
          { ...nuevo, id: ++idRef.current, tecla, x: 6 + Math.random() * 64, dur: (5.5 + Math.random() * 2) / ritmo, estado: 'cayendo', t: Date.now() },
        ];
      });
    }, intervalo);
    return () => clearInterval(id);
  }, [fase, siguiente, ritmo]);

  // Condiciones de fin
  useEffect(() => {
    if (fase === 'juego' && (vidas <= 0 || atrapadas >= meta)) {
      if (atrapadas >= meta) {
        setConfeti((c) => c + 1);
        setAviso({ tipo: 'ok', texto: '¡Meta cumplida!', id: Date.now() });
      } else setAviso({ tipo: 'mal', texto: '¡Se acabaron las vidas!', id: Date.now() });
      setItems((l) => l.map((x) => (x.estado === 'cayendo' ? { ...x, estado: 'perdida', t: Date.now() } : x)));
      const t = setTimeout(() => setFase('fin'), 900);
      return () => clearTimeout(t);
    }
    return undefined;
  }, [vidas, atrapadas, meta, fase]);

  const marcar = (id, estado) => setItems((l) => l.map((x) => (x.id === id ? { ...x, estado, t: Date.now() } : x)));

  const perderVida = () => {
    setCombo(0);
    setGolpe((g) => g + 1);
    vibrar([100, 50, 100]);
    setVidas((v) => v - 1);
  };

  const tocar = (item, el) => {
    if (item.estado !== 'cayendo' || fase !== 'juego' || vidasRef.current <= 0 || atrapadas >= meta) return;
    const r = el?.getBoundingClientRect();
    const z = zonaRef.current?.getBoundingClientRect();
    if (item.ok) {
      const c = combo + 1;
      // Rapidez: cuanto más arriba la atrapes, más puntos (0-30)
      const altura = r && z ? Math.max(0, Math.min(1, 1 - (r.top - z.top) / z.height)) : 0;
      const rapidez = Math.round(altura * 30);
      const extra = c > 1 ? Math.min(c, 6) * 10 : 0;
      const ganados = 50 + rapidez + extra;
      sonar('moneda');
      setTimeout(() => sonar('correcto'), 90);
      vibrar(30);
      marcar(item.id, 'atrapada');
      if (r && z) setChispa({ x: r.left - z.left + r.width / 2, y: r.top - z.top, texto: '¡Bien!', id: item.id });
      setPuntos((p) => p + ganados);
      setCombo(c);
      setMejorRacha((m) => Math.max(m, c));
      setAtrapadas((a) => a + 1);
      if (c >= 5 && c % 5 === 0) setConfeti((n) => n + 1);
      setAviso({ tipo: 'ok', texto: `¡«${item.texto}» atrapada!${c > 1 ? ` · ${c} seguidas` : ''}`, id: Date.now() });
    } else {
      sonar('incorrecto');
      marcar(item.id, 'error');
      setErrores((n) => n + 1);
      perderVida();
      setAviso({ tipo: 'mal', texto: `«${item.texto}» no era. −1 vida`, id: Date.now() });
    }
  };

  const llegoAlSuelo = (item) => {
    if (item.estado !== 'cayendo') return;
    marcar(item.id, 'perdida');
    if (item.ok && fase === 'juego' && vidasRef.current > 0) {
      sonar('choque');
      setEscapadas((n) => n + 1);
      perderVida();
      setAviso({ tipo: 'mal', texto: `¡Se escapó «${item.texto}»! −1 vida`, id: Date.now() });
    }
  };

  // Teclado: 1-4 atrapa la tarjeta con ese número
  useEffect(() => {
    if (fase !== 'juego') return undefined;
    const abajo = (e) => {
      if (e.ctrlKey || e.metaKey || e.altKey || e.target.closest?.('input, textarea, select')) return;
      if (!/^[1-4]$/.test(e.key)) return;
      const it = items.find((x) => x.estado === 'cayendo' && x.tecla === Number(e.key));
      if (!it) return;
      e.preventDefault();
      tocar(it, zonaRef.current?.querySelector(`[data-gota="${it.id}"]`));
    };
    window.addEventListener('keydown', abajo);
    return () => window.removeEventListener('keydown', abajo);
  });

  const reiniciar = () => {
    setItems([]);
    setVidas(3);
    setPuntos(0);
    setCombo(0);
    setMejorRacha(0);
    setAtrapadas(0);
    setErrores(0);
    setEscapadas(0);
    setAviso(null);
    setChispa(null);
    bolsaRef.current = [];
    setFase('juego');
  };

  if (fase === 'inicio')
    return (
      <InicioJuego
        icono={CloudRain}
        titulo={actividad.titulo || 'Lluvia de palabras'}
        instruccion={actividad.objetivo}
        color="#0369a1"
        reglas={[`Atrapa ${meta}`, '3 vidas', 'No toques las incorrectas', 'Atrápala alta = más puntos']}
        onJugar={() => setFase('juego')}
      />
    );

  if (fase === 'fin')
    return (
      <FinJuego
        aciertos={Math.min(atrapadas, meta)}
        total={meta}
        puntos={puntos}
        mensaje={atrapadas >= meta ? `¡Lo lograste!${mejorRacha > 2 ? ` Mejor racha: ${mejorRacha}.` : ''}` : '¡Se acabaron las vidas!'}
        onRepetir={reiniciar}
        onContinuar={() => onComplete({ aciertos: Math.min(atrapadas, meta), total: meta, detalle: { puntos, mejorRacha, errores, escapadas } })}
      />
    );

  return (
    <div className="tarjeta ki-lluvia">
      <Confetti key={confeti} activo={confeti > 0} />
      <Marcador puntos={puntos} vidas={vidas} combo={combo} progreso={`${atrapadas}/${meta}`} />
      <div className="lv-cinta mb-3 flex items-center gap-2 rounded-2xl p-2">
        <BotonEscuchar texto={actividad.objetivo} />
        <p className="flex-1 font-black">
          <Target className="mr-1 inline size-4 text-sky-700" aria-hidden="true" />
          {actividad.objetivo}
        </p>
        {combo > 1 && (
          <span key={combo} className="chip animate-pop bg-orange-100 text-orange-800">
            <Flame className="size-4" aria-hidden="true" /> {combo}
          </span>
        )}
      </div>
      <div className="escenario [--ratio:0.8] [--reservado:17rem]">
        <div
          ref={zonaRef}
          className="lv-zona relative aspect-[4/5] w-full overflow-hidden rounded-3xl select-none"
          style={{ '--alto-caida': `${alto}px` }}
        >
          <span className="lv-nube pointer-events-none absolute -top-4 left-[8%] h-10 w-28 rounded-full" aria-hidden="true" />
          <span className="lv-nube pointer-events-none absolute -top-3 right-[10%] h-9 w-24 rounded-full" aria-hidden="true" />
          {golpe > 0 && <span key={golpe} className="lv-golpe pointer-events-none absolute inset-0 z-10" aria-hidden="true" />}
          {items.map((it) => (
            <button
              key={it.id}
              data-gota={it.id}
              type="button"
              onClick={(e) => tocar(it, e.currentTarget)}
              onAnimationEnd={(e) => e.animationName === 'caer' && llegoAlSuelo(it)}
              disabled={it.estado !== 'cayendo'}
              className={`lv-gota juego-mov absolute top-0 flex min-h-12 items-center rounded-2xl border-2 px-4 py-2.5 text-lg font-black shadow-md transition-[opacity,scale] sm:text-xl ${it.estado === 'atrapada' ? 'lv-atrapada' : it.estado === 'error' ? 'lv-error' : ''}`}
              style={{
                left: `${it.x}%`,
                '--k': COLORES_GOTA[it.id % COLORES_GOTA.length],
                '--dur': `${it.dur}s`,
                animation: `caer ${it.dur}s linear forwards`,
                animationPlayState: it.estado === 'cayendo' ? 'running' : 'paused',
                opacity: it.estado === 'cayendo' ? 1 : it.estado === 'perdida' ? 0 : undefined,
                transitionDuration: '.5s',
              }}
              aria-label={`${!tactil && it.tecla ? `${it.tecla}: ` : ''}${it.texto}`}
            >
              <span className={`flex items-center gap-2 ${it.estado === 'error' ? 'lv-tiembla' : ''}`}>
                {!tactil && it.tecla && (
                  <span className="lv-tecla flex size-6 shrink-0 items-center justify-center rounded-md text-xs font-black" aria-hidden="true">
                    {it.tecla}
                  </span>
                )}
                {it.texto}
              </span>
            </button>
          ))}
          {chispa && <Chispas key={chispa.id} x={chispa.x} y={chispa.y} texto={chispa.texto} color="#0ea5e9" />}
          <div className="lv-suelo absolute inset-x-0 bottom-0 h-4" aria-hidden="true" />
        </div>
      </div>

      <p
        key={aviso?.id}
        role="status"
        aria-live="polite"
        className={`mt-3 min-h-7 text-center text-lg font-black ${aviso ? 'lv-aviso' : ''} ${aviso?.tipo === 'ok' ? 'lv-verde' : aviso?.tipo === 'mal' ? 'lv-rojo' : 'text-suave'}`}
      >
        {aviso?.texto || '¡Toca las palabras correctas antes de que toquen el suelo!'}
      </p>
      {!tactil && (
        <p className="mt-1 flex items-center justify-center gap-1.5 text-xs font-bold text-suave">
          <Keyboard className="size-4" aria-hidden="true" /> Teclas 1-4: atrapa la tarjeta con ese número
        </p>
      )}

      <style>{ESTILOS}</style>
    </div>
  );
}

// Color de cada tarjeta que cae (estilo infantil).
const COLORES_GOTA = ['#ef4444', '#f97316', '#eab308', '#22c55e', '#3b82f6', '#a855f7'];

const ESTILOS = `
/* Estilo infantil (verde): fondo suave, cinta del objetivo, chips amarillos, cielo enmarcado y gotas de colores. */
.tarjeta.ki-lluvia, .vista-completa .ajuste-caja > .modo-juego > .tarjeta.ki-lluvia { background: linear-gradient(160deg, #dcfce7 0%, #fef9c3 60%, #fff7ed 100%) !important; border: 2px solid #bbf7d0 !important; }
:root.oscuro .tarjeta.ki-lluvia, :root.oscuro .vista-completa .ajuste-caja > .modo-juego > .tarjeta.ki-lluvia { background: linear-gradient(160deg, #10291f 0%, #1e1b3a 60%, #2a2118 100%) !important; border-color: #166534 !important; }
.ki-lluvia > .space-y-2 > div > span.tabular-nums { background: #fff; color: #3730a3; border: 2px solid #c7d2fe; border-radius: 999px; padding: .1rem .7rem; font-weight: 900; }
.ki-lluvia .lv-cinta { background: #15803d; color: #ffffff; box-shadow: 0 8px 18px -6px #166534; }
.ki-lluvia .lv-cinta button { background: #ffffff; color: #16a34a; }
.ki-lluvia .lv-cinta svg.text-sky-700 { color: #fde047; }
.ki-lluvia .lv-zona { border: 2px solid #4ade80; box-shadow: 0 11px 24px -9px #16a34a; background: radial-gradient(ellipse 20% 10% at 20% 30%, #ffffff 60%, transparent 62%), radial-gradient(ellipse 24% 12% at 78% 45%, #ffffff 60%, transparent 62%), linear-gradient(#7dd3fc, #e0f2fe 60%, #dcfce7); }
:root.oscuro .ki-lluvia .lv-zona { border-color: #15803d; box-shadow: 0 11px 24px -9px #14532d; }
.ki-lluvia .escenario { padding-bottom: 7px; }
.ki-lluvia .lv-gota:not(.lv-atrapada, .lv-error) { border-width: 2px; border-color: var(--k); background: color-mix(in srgb, var(--k) 16%, #ffffff); color: #1e293b; box-shadow: 0 8px 18px -6px color-mix(in srgb, var(--k) 70%, transparent); }
:root.oscuro .ki-lluvia .lv-gota:not(.lv-atrapada, .lv-error) { background: color-mix(in srgb, var(--k) 24%, #23262b); color: #f1f5f9; }
.ki-lluvia .lv-gota:not(:disabled):active { scale: .95; box-shadow: none; }
.ki-lluvia .lv-gota.lv-atrapada { background: #15803d; color: #ffffff; border-color: #15803d; }
.ki-lluvia .lv-tecla { background: color-mix(in srgb, var(--k) 65%, #000); color: #ffffff; }
@media (max-width: 640px) { .tarjeta.ki-lluvia { padding: .5rem; border-width: 2px !important; } .ki-lluvia .lv-zona { border-width: 2px; } }
.lv-zona { background: linear-gradient(#c7d2fe, #e0f2fe 55%, #ecfdf5); }
:root.oscuro .lv-zona { background: linear-gradient(#111a3a, #14254a 60%, #12302a); }
.lv-nube { background: #ffffffcc; box-shadow: 18px 8px 0 -2px #ffffffcc, -16px 10px 0 -4px #ffffffcc; }
:root.oscuro .lv-nube { background: #64748b55; box-shadow: 18px 8px 0 -2px #64748b55, -16px 10px 0 -4px #64748b55; }
.lv-suelo { background: linear-gradient(#4ade80, #16a34a); }
.lv-gota { background: #ffffff; color: #0f172a; border-color: #bae6fd; }
:root.oscuro .lv-gota { background: #1e293b; color: #f1f5f9; border-color: #38bdf8; }
.lv-tecla { background: #0f172a; color: #ffffff; }
:root.oscuro .lv-tecla { background: #e2e8f0; color: #0f172a; }
.lv-gota.lv-atrapada { background: #bbf7d0; color: #14532d; border-color: #22c55e; opacity: 0; scale: 1.35; }
.lv-gota.lv-error { background: #fecdd3; color: #881337; border-color: #f43f5e; opacity: 0; }
.lv-tiembla { animation: lv-tiembla .4s ease-in-out; }
.lv-verde { color: #047857; }
.lv-rojo { color: #b91c1c; }
:root.oscuro .lv-verde { color: #6ee7b7; }
:root.oscuro .lv-rojo { color: #fca5a5; }
.lv-gota:disabled { cursor: default; }
@keyframes lv-tiembla { 0%, 100% { translate: 0 } 25%, 75% { translate: -6px } 50% { translate: 6px } }
@keyframes lv-golpe { from { box-shadow: inset 0 0 0 6px #f43f5ecc, inset 0 0 60px #f43f5e66 } to { box-shadow: inset 0 0 0 0 #f43f5e00 } }
.lv-golpe { border-radius: inherit; animation: lv-golpe .6s ease-out forwards; }
@keyframes lv-aviso { from { transform: scale(.9); opacity: .4 } to { transform: none; opacity: 1 } }
.lv-aviso { animation: lv-aviso .2s ease-out; }
@media (prefers-reduced-motion: reduce) {
  .lv-golpe, .lv-aviso, .lv-tiembla { animation: none; }
  .lv-gota.lv-atrapada { scale: none; }
}
`;
