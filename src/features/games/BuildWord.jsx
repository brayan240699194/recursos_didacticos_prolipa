import { useEffect, useMemo, useState } from 'react';
import { Blocks, Volume2 } from 'lucide-react';
import { useSpeechSynthesis } from '../../hooks/useSpeechSynthesis.js';
import { mezclar } from '../../utils/text.js';
import { sonar } from '../../utils/sound.js';
import { FinJuego, InicioJuego, Marcador } from './comun.jsx';

// Arma la palabra: escucha la palabra, mira la pista y toca las letras en orden.
// Si te equivocas, las letras mal ubicadas regresan solas y las correctas se quedan.
// { tipo: "construir-palabra", titulo, instruccion?, idioma?, items: [{ palabra, pista? }], extras?: 2 }
const DISTRACTORAS = 'aeiosrnlmtcdpb';

export default function BuildWord({ actividad, onComplete }) {
  const lang = actividad.idioma || 'es-EC';
  const items = actividad.items;
  const [fase, setFase] = useState('inicio');
  const [i, setI] = useState(0);
  const [colocadas, setColocadas] = useState([]); // índices de fichas en cada casilla (null = vacía)
  const [estado, setEstado] = useState(null); // null | 'ok' | 'error'
  const [errores, setErrores] = useState(0);
  const [aciertos, setAciertos] = useState(0);
  const [puntos, setPuntos] = useState(0);
  const [partida, setPartida] = useState(0);
  const { hablar } = useSpeechSynthesis();
  const item = items[i];
  const letras = [...item.palabra];

  const fichas = useMemo(() => {
    const extra = Array.from({ length: actividad.extras ?? (letras.length > 4 ? 2 : 1) }, () => DISTRACTORAS[Math.floor(Math.random() * DISTRACTORAS.length)]);
    let m = mezclar([...letras, ...extra].map((l, id) => ({ id, l })));
    for (let k = 0; k < 5 && m.slice(0, letras.length).map((x) => x.l).join('') === item.palabra; k++) m = mezclar(m);
    return m;
  }, [i, partida]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    if (fase !== 'juego') return undefined;
    setColocadas(Array(letras.length).fill(null));
    const t = setTimeout(() => hablar(item.palabra, { lang }), 300);
    return () => clearTimeout(t);
  }, [i, fase, partida]); // eslint-disable-line react-hooks/exhaustive-deps

  const usada = (id) => colocadas.includes(id);
  const poner = (f) => {
    if (estado === 'ok' || usada(f.id)) return;
    const hueco = colocadas.indexOf(null);
    if (hueco < 0) return;
    sonar('click');
    const nuevas = [...colocadas];
    nuevas[hueco] = f.id;
    setColocadas(nuevas);
    setEstado(null);
    if (!nuevas.includes(null)) revisar(nuevas);
  };
  const quitar = (k) => {
    if (estado === 'ok' || colocadas[k] == null) return;
    const nuevas = [...colocadas];
    nuevas[k] = null;
    setColocadas(nuevas);
  };

  const revisar = (nuevas) => {
    const escrito = nuevas.map((id) => fichas.find((f) => f.id === id).l);
    if (escrito.join('') === item.palabra) {
      sonar('correcto');
      setEstado('ok');
      hablar(item.palabra, { lang });
      const primera = errores === 0;
      if (primera) setAciertos((a) => a + 1);
      setPuntos((p) => p + (primera ? 100 : 50) + letras.length * 5);
      setTimeout(() => {
        if (i + 1 < items.length) {
          setI(i + 1);
          setEstado(null);
          setErrores(0);
        } else setFase('fin');
      }, 1300);
    } else {
      sonar('incorrecto');
      setEstado('error');
      setErrores((e) => e + 1);
      // Las letras correctas se quedan; las demás regresan.
      setTimeout(() => {
        setColocadas(nuevas.map((id, k) => (escrito[k] === letras[k] ? id : null)));
        setEstado(null);
      }, 600);
    }
  };

  if (fase === 'inicio')
    return (
      <InicioJuego
        icono={Blocks}
        titulo={actividad.titulo || 'Arma la palabra'}
        instruccion={actividad.instruccion || 'Escucha la palabra y toca las letras en el orden correcto.'}
        color="#10b981"
        reglas={[`${items.length} palabras`, 'Las letras correctas se quedan']}
        onJugar={() => setFase('juego')}
      />
    );

  if (fase === 'fin')
    return (
      <FinJuego
        aciertos={aciertos}
        total={items.length}
        puntos={puntos}
        onRepetir={() => {
          setI(0);
          setAciertos(0);
          setPuntos(0);
          setErrores(0);
          setEstado(null);
          setPartida((n) => n + 1);
          setFase('juego');
        }}
        onContinuar={() => onComplete({ aciertos, total: items.length, detalle: { puntos } })}
      />
    );

  return (
    <div className="tarjeta">
      <Marcador puntos={puntos} progreso={`${i + 1}/${items.length}`} />
      <div className="flex flex-col items-center gap-4 rounded-3xl bg-linear-to-b from-emerald-50 to-white px-3 py-6">
        {item.pista && (
          <span key={i} className="animate-[rebote_.45s_ease-out] text-6xl" aria-hidden="true">
            {item.pista}
          </span>
        )}
        <button
          type="button"
          onClick={() => hablar(item.palabra, { lang })}
          className="inline-flex items-center gap-2 rounded-full bg-white px-4 py-2 font-extrabold text-emerald-700 shadow-sm ring-1 ring-emerald-200 hover:bg-emerald-50"
        >
          <Volume2 className="size-5" aria-hidden="true" /> Escuchar
        </button>

        {/* Casillas */}
        <div className={`flex flex-wrap justify-center gap-1.5 sm:gap-2 ${estado === 'error' ? 'animate-temblor' : ''}`} aria-live="polite">
          {letras.map((_, k) => {
            const id = colocadas[k];
            const f = id != null ? fichas.find((x) => x.id === id) : null;
            return (
              <button
                key={k}
                type="button"
                onClick={() => quitar(k)}
                aria-label={f ? `Letra ${f.l}, toca para quitar` : 'Casilla vacía'}
                className={`flex size-12 items-center justify-center rounded-xl border-b-4 text-2xl font-black transition sm:size-14 sm:text-3xl ${
                  estado === 'ok'
                    ? 'animate-[rebote_.4s_ease-out] border-emerald-600 bg-emerald-500 text-white'
                    : f
                      ? 'border-marca-300 bg-white text-tinta shadow-sm'
                      : 'border-dashed border-slate-300 bg-slate-100'
                }`}
                style={estado === 'ok' ? { animationDelay: `${k * 60}ms` } : undefined}
              >
                {f?.l}
              </button>
            );
          })}
        </div>
      </div>

      {/* Fichas */}
      <div className="mt-5 flex flex-wrap justify-center gap-2" aria-label="Letras disponibles">
        {fichas.map((f) => (
          <button
            key={`${i}-${f.id}`}
            type="button"
            onClick={() => poner(f)}
            disabled={usada(f.id) || estado === 'ok'}
            className={`flex size-14 items-center justify-center rounded-2xl text-2xl font-black transition sm:size-16 sm:text-3xl ${
              usada(f.id) ? 'scale-75 bg-slate-100 text-transparent' : 'bg-marca-600 text-white shadow-[0_4px_0_0_var(--color-marca-800)] hover:-translate-y-0.5 active:translate-y-1 active:shadow-none'
            }`}
          >
            {f.l}
          </button>
        ))}
      </div>
    </div>
  );
}
