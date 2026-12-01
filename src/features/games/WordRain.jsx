import { useCallback, useEffect, useRef, useState } from 'react';
import { CloudRain } from 'lucide-react';
import { BotonEscuchar } from '../../components/ui/Comunes.jsx';
import { mezclar } from '../../utils/text.js';
import { sonar } from '../../utils/sound.js';
import { Chispas, FinJuego, InicioJuego, Marcador } from './comun.jsx';

// Lluvia de palabras: caen tarjetas; atrapa (toca) solo las correctas antes de que lleguen al suelo.
// Tocar una incorrecta o dejar caer una correcta cuesta una vida.
// { tipo: "atrapar", titulo, objetivo: "Atrapa las palabras bien escritas", correctos: [...], incorrectos: [...],
//   meta?: 8, velocidad?: 1 (más alto = más rápido) }
// La caída usa animación CSS (no JavaScript cuadro a cuadro): fluida incluso en equipos modestos.
const ALTO = 420;

export default function WordRain({ actividad, onComplete }) {
  const meta = Math.min(actividad.meta ?? 8, actividad.correctos.length * 2);
  const velocidad = actividad.velocidad ?? 1;
  const [fase, setFase] = useState('inicio');
  const [items, setItems] = useState([]); // { id, texto, ok, x, dur, estado }
  const [vidas, setVidas] = useState(3);
  const [puntos, setPuntos] = useState(0);
  const [combo, setCombo] = useState(0);
  const [atrapadas, setAtrapadas] = useState(0);
  const [chispa, setChispa] = useState(null);
  const bolsaRef = useRef([]);
  const idRef = useRef(0);
  const zonaRef = useRef(null);

  const siguiente = useCallback(() => {
    if (!bolsaRef.current.length)
      bolsaRef.current = mezclar([...actividad.correctos.map((t) => ({ texto: t, ok: true })), ...actividad.incorrectos.map((t) => ({ texto: t, ok: false }))]);
    return bolsaRef.current.pop();
  }, [actividad.correctos, actividad.incorrectos]);

  // Generador de tarjetas
  useEffect(() => {
    if (fase !== 'juego') return undefined;
    const intervalo = Math.max(650, 1300 / velocidad);
    const id = setInterval(() => {
      setItems((lista) => {
        const vivas = lista.filter((x) => x.estado === 'cayendo');
        if (vivas.length >= 4) return lista;
        const nuevo = siguiente();
        return [
          ...lista.filter((x) => x.estado === 'cayendo' || Date.now() - x.t < 700),
          { ...nuevo, id: ++idRef.current, x: 6 + Math.random() * 64, dur: (5.5 + Math.random() * 2) / velocidad, estado: 'cayendo', t: Date.now() },
        ];
      });
    }, intervalo);
    return () => clearInterval(id);
  }, [fase, siguiente, velocidad]);

  // Condiciones de fin
  useEffect(() => {
    if (fase === 'juego' && (vidas <= 0 || atrapadas >= meta)) {
      const t = setTimeout(() => setFase('fin'), 500);
      return () => clearTimeout(t);
    }
    return undefined;
  }, [vidas, atrapadas, meta, fase]);

  const marcar = (id, estado) => setItems((l) => l.map((x) => (x.id === id ? { ...x, estado, t: Date.now() } : x)));

  const tocar = (item, e) => {
    if (item.estado !== 'cayendo' || fase !== 'juego') return;
    const r = e.currentTarget.getBoundingClientRect();
    const z = zonaRef.current.getBoundingClientRect();
    if (item.ok) {
      const c = combo + 1;
      const ganados = 50 + (c > 1 ? c * 10 : 0);
      sonar('correcto');
      marcar(item.id, 'atrapada');
      setChispa({ x: r.left - z.left + r.width / 2, y: r.top - z.top, texto: `+${ganados}`, id: item.id });
      setPuntos((p) => p + ganados);
      setCombo(c);
      setAtrapadas((a) => a + 1);
    } else {
      sonar('incorrecto');
      marcar(item.id, 'error');
      setCombo(0);
      setVidas((v) => v - 1);
    }
  };

  const llegoAlSuelo = (item) => {
    if (item.estado !== 'cayendo') return;
    marcar(item.id, 'perdida');
    if (item.ok && fase === 'juego') {
      sonar('choque');
      setCombo(0);
      setVidas((v) => v - 1);
    }
  };

  const reiniciar = () => {
    setItems([]);
    setVidas(3);
    setPuntos(0);
    setCombo(0);
    setAtrapadas(0);
    bolsaRef.current = [];
    setFase('juego');
  };

  if (fase === 'inicio')
    return (
      <InicioJuego
        icono={CloudRain}
        titulo={actividad.titulo || 'Lluvia de palabras'}
        instruccion={actividad.objetivo}
        color="#0ea5e9"
        reglas={[`Atrapa ${meta}`, '3 vidas', 'No toques las incorrectas']}
        onJugar={() => setFase('juego')}
      />
    );

  if (fase === 'fin')
    return (
      <FinJuego
        aciertos={Math.min(atrapadas, meta)}
        total={meta}
        puntos={puntos}
        mensaje={atrapadas >= meta ? '¡Lo lograste!' : '¡Se acabaron las vidas!'}
        onRepetir={reiniciar}
        onContinuar={() => onComplete({ aciertos: Math.min(atrapadas, meta), total: meta, detalle: { puntos } })}
      />
    );

  return (
    <div className="tarjeta">
      <Marcador puntos={puntos} vidas={vidas} combo={combo} progreso={`${atrapadas}/${meta}`} />
      <div className="mb-3 flex items-center gap-2 rounded-2xl bg-slate-50 p-2">
        <BotonEscuchar texto={actividad.objetivo} />
        <p className="font-black">{actividad.objetivo}</p>
      </div>
      <div
        ref={zonaRef}
        className="relative overflow-hidden rounded-3xl bg-linear-to-b from-indigo-100 via-sky-50 to-emerald-50 select-none"
        style={{ height: ALTO, '--alto-caida': `${ALTO}px` }}
      >
        {items.map((it) => (
          <button
            key={it.id}
            type="button"
            onClick={(e) => tocar(it, e)}
            onAnimationEnd={(e) => e.animationName === 'caer' && llegoAlSuelo(it)}
            className="juego-mov absolute top-0 rounded-2xl border-2 border-white bg-white px-4 py-2.5 text-lg font-black shadow-md transition-[opacity,background-color] sm:text-xl"
            style={{
              left: `${it.x}%`,
              '--dur': `${it.dur}s`,
              animation: `caer ${it.dur}s linear forwards`,
              animationPlayState: it.estado === 'cayendo' ? 'running' : 'paused',
              opacity: it.estado === 'cayendo' ? 1 : 0,
              background: it.estado === 'error' ? '#fecdd3' : it.estado === 'atrapada' ? '#bbf7d0' : undefined,
              color: it.estado === 'error' || it.estado === 'atrapada' ? '#1d2330' : undefined,
              transitionDuration: '.5s',
            }}
            aria-label={it.texto}
          >
            {it.texto}
          </button>
        ))}
        {chispa && <Chispas key={chispa.id} x={chispa.x} y={chispa.y} texto={chispa.texto} color="#10b981" />}
        <div className="absolute inset-x-0 bottom-0 h-3 bg-emerald-300/60" aria-hidden="true" />
      </div>
    </div>
  );
}
