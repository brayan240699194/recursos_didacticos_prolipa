import { useState } from 'react';
import Boton from '../../components/ui/Boton.jsx';
import { BotonEscuchar } from '../../components/ui/Comunes.jsx';
import { sonar } from '../../utils/sound.js';
import Encabezado from '../lesson/activities/Encabezado.jsx';

// "Enseña a una IA": el niño etiqueta ejemplos (datos de entrenamiento) y luego una IA real
// —un clasificador de vecino más cercano (k-NN, k=1)— predice casos nuevos usando SOLO esas
// etiquetas. Si el niño etiqueta mal, la IA aprende mal: así se entiende el sesgo de datos.
const distancia = (a, b) => Math.sqrt(a.reduce((s, v, i) => s + (v - b[i]) ** 2, 0));

function predecir(entrenamiento, rasgos) {
  let mejor = null;
  for (const e of entrenamiento) {
    const d = distancia(e.rasgos, rasgos);
    if (!mejor || d < mejor.d) mejor = { d, categoria: e.etiqueta, vecino: e };
  }
  return mejor;
}

export default function TrainAI({ actividad, onComplete }) {
  const [etiquetas, setEtiquetas] = useState({});
  const [fase, setFase] = useState('entrenar');
  const [mostradas, setMostradas] = useState(0);
  const cats = actividad.categorias;
  const nombreCat = (id) => cats.find((c) => c.id === id);
  const completo = actividad.ejemplos.every((_, i) => etiquetas[i]);

  const entrenamiento = actividad.ejemplos.map((e, i) => ({ ...e, etiqueta: etiquetas[i] }));
  const predicciones = actividad.pruebas.map((p) => ({ ...p, pred: predecir(entrenamiento, p.rasgos) }));
  const aciertosIA = predicciones.filter((p) => p.pred?.categoria === p.categoria).length;
  const etiquetasBien = actividad.ejemplos.filter((e, i) => etiquetas[i] === e.categoria).length;

  const probar = () => {
    setFase('probar');
    setMostradas(0);
    predicciones.forEach((p, k) =>
      setTimeout(() => {
        setMostradas(k + 1);
        sonar(p.pred?.categoria === p.categoria ? 'correcto' : 'incorrecto');
      }, 700 * (k + 1)),
    );
  };

  return (
    <div className="tarjeta">
      <Encabezado tipo="🧠 Inteligencia artificial" titulo={actividad.titulo} instruccion={actividad.instruccion} />

      {fase === 'entrenar' ? (
        <>
          <p className="mb-3 rounded-2xl bg-violet-50 p-3 text-sm text-violet-900">
            <strong>Paso 1 · Entrenar:</strong> tus respuestas son los <em>datos de entrenamiento</em> de la IA.
          </p>
          <ul className="space-y-2">
            {actividad.ejemplos.map((e, i) => (
              <li key={i} className="flex flex-wrap items-center gap-3 rounded-2xl bg-slate-50 p-3">
                <span className="text-4xl" aria-hidden="true">{e.icono}</span>
                <span className="min-w-32 flex-1 font-semibold">{e.nombre}</span>
                <div className="flex gap-2" role="group" aria-label={`Etiqueta para ${e.nombre}`}>
                  {cats.map((c) => (
                    <button
                      key={c.id}
                      type="button"
                      onClick={() => {
                        sonar('click');
                        setEtiquetas((x) => ({ ...x, [i]: c.id }));
                      }}
                      aria-pressed={etiquetas[i] === c.id}
                      className={`rounded-xl border-2 border-b-4 px-3 py-2 text-sm font-bold ${etiquetas[i] === c.id ? 'border-violet-500 bg-violet-100' : 'border-slate-200 bg-white'}`}
                    >
                      {c.icono} {c.nombre}
                    </button>
                  ))}
                </div>
              </li>
            ))}
          </ul>
          <Boton className="mt-5 w-full" tamano="lg" disabled={!completo} onClick={probar}>
            🤖 ¡Entrenar y probar mi IA!
          </Boton>
        </>
      ) : (
        <>
          <p className="mb-3 rounded-2xl bg-violet-50 p-3 text-sm text-violet-900">
            <strong>Paso 2 · Probar:</strong> la IA nunca vio estos casos. Decide comparándolos con el ejemplo más parecido que le enseñaste.
          </p>
          <ul className="grid gap-2 sm:grid-cols-2">
            {predicciones.map((p, k) => {
              const visible = k < mostradas;
              const ok = p.pred?.categoria === p.categoria;
              return (
                <li key={k} className={`flex items-center gap-3 rounded-2xl p-3 ${visible ? (ok ? 'bg-emerald-50 ring-2 ring-emerald-300' : 'bg-rose-50 ring-2 ring-rose-300') : 'bg-slate-50'}`}>
                  <span className="text-4xl" aria-hidden="true">{p.icono}</span>
                  <div className="flex-1 text-sm">
                    <p className="font-bold">{p.nombre}</p>
                    {visible ? (
                      <p>
                        IA: {nombreCat(p.pred.categoria)?.icono} {nombreCat(p.pred.categoria)?.nombre} {ok ? '✅' : '❌'}
                        <br />
                        <span className="text-slate-500">Se parece a: {p.pred.vecino.icono} {p.pred.vecino.nombre}</span>
                      </p>
                    ) : (
                      <p className="animate-pulse text-slate-400">pensando…</p>
                    )}
                  </div>
                </li>
              );
            })}
          </ul>
          {mostradas >= predicciones.length && (
            <div className="mt-5 animate-entrar rounded-2xl bg-slate-50 p-4">
              <p className="text-lg font-bold">
                Tu IA acertó {aciertosIA} de {predicciones.length} {aciertosIA === predicciones.length ? '🎉' : '🤔'}
              </p>
              {etiquetasBien < actividad.ejemplos.length && (
                <p className="mt-1 text-sm text-rose-700">
                  Ojo: {actividad.ejemplos.length - etiquetasBien} ejemplo(s) de entrenamiento estaban mal etiquetados. ¡Por eso la IA se confundió!
                </p>
              )}
              {actividad.explicacion && (
                <div className="mt-2 flex items-start gap-2">
                  <BotonEscuchar texto={actividad.explicacion} />
                  <p className="text-slate-700">{actividad.explicacion}</p>
                </div>
              )}
              <div className="mt-4 flex flex-wrap gap-2">
                <Boton variante="secundario" onClick={() => setFase('entrenar')}>
                  🔁 Reentrenar
                </Boton>
                <Boton
                  variante="exito"
                  className="flex-1"
                  onClick={() => onComplete({ aciertos: aciertosIA, total: predicciones.length, detalle: { etiquetasBien, total: actividad.ejemplos.length } })}
                >
                  Continuar
                </Boton>
              </div>
            </div>
          )}
        </>
      )}
    </div>
  );
}
