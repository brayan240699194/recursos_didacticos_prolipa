import { useEffect, useMemo, useRef, useState } from 'react';
import Boton from '../../ui/componentes/Boton.jsx';
import Confetti from '../../ui/componentes/Confetti.jsx';
import { Estrellas } from '../../ui/componentes/Comunes.jsx';
import { sonar } from '../../ui/sonido.js';
import Encabezado from '../lesson/activities/Encabezado.jsx';
import RobotBoard from './RobotBoard.jsx';
import {
  OPERACIONES, calcularEstrellas, contarBloques, ejecutar, estadoInicial, nuevoId, parsearNivel,
} from '../../dominio/robotica/engine.js';

// ============================================================================
//  COMPONENTE A — Minijuego de lógica y robótica (estilo Lightbot)
//  - Programación por bloques visuales TÁCTIL: tocar un bloque lo agrega al programa.
//  - El bloque "Repetir" crea un contenedor; tocarlo lo vuelve el destino activo
//    (así se pueden anidar bucles sin arrastrar, ideal para tablets).
//  - El motor (engine.js) calcula la traza completa; este componente solo la anima.
//  - Se eligió este editor propio en lugar de Blockly porque pesa ~10 KB frente a ~1 MB,
//    clave para equipos escolares de bajos recursos. engine.js acepta el mismo árbol de
//    bloques, así que se podría conectar Blockly en el futuro sin cambiar el motor.
// ============================================================================

const VELOCIDADES = { lento: 750, normal: 420, rapido: 160 };
const PROFUNDIDAD_MAX = 2;

// ---- Operaciones inmutables sobre el árbol del programa ----
const agregarEn = (bloques, destino, nuevo) =>
  destino === 'main'
    ? [...bloques, nuevo]
    : bloques.map((b) => (b.id === destino ? { ...b, cuerpo: [...b.cuerpo, nuevo] } : b.cuerpo ? { ...b, cuerpo: agregarEn(b.cuerpo, destino, nuevo) } : b));
const quitar = (bloques, id) => bloques.filter((b) => b.id !== id).map((b) => (b.cuerpo ? { ...b, cuerpo: quitar(b.cuerpo, id) } : b));
const cambiarVeces = (bloques, id, d) =>
  bloques.map((b) => (b.id === id ? { ...b, veces: Math.min(9, Math.max(2, b.veces + d)) } : b.cuerpo ? { ...b, cuerpo: cambiarVeces(b.cuerpo, id, d) } : b));
const profundidadDe = (bloques, id, nivel = 1) => {
  for (const b of bloques) {
    if (b.id === id) return nivel;
    if (b.cuerpo) {
      const p = profundidadDe(b.cuerpo, id, nivel + 1);
      if (p) return p;
    }
  }
  return 0;
};
const existe = (bloques, id) => bloques.some((b) => b.id === id || (b.cuerpo && existe(b.cuerpo, id)));

function ListaBloques({ bloques, destino, setDestino, activo, ejecutando, onQuitar, onVeces, profundidad = 0 }) {
  return (
    <ol className="flex flex-wrap gap-2">
      {bloques.map((b, k) => {
        const op = OPERACIONES[b.op];
        const esActivo = activo === b.id;
        if (b.op === 'repetir') {
          const esDestino = destino === b.id;
          return (
            <li key={b.id} className="w-full">
              <div
                className={`rounded-2xl border-2 p-2 transition ${esDestino ? 'border-violet-500 bg-violet-50 ring-2 ring-violet-300' : 'border-violet-300 bg-violet-50/50'} ${esActivo ? 'ring-4 ring-yellow-300' : ''}`}
              >
                <div className="mb-2 flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    disabled={ejecutando}
                    onClick={() => setDestino(esDestino ? 'main' : b.id)}
                    className="flex items-center gap-1 rounded-xl bg-violet-500 px-3 py-2 font-bold text-white"
                    aria-pressed={esDestino}
                    aria-label={`Repetir ${b.veces} veces. ${esDestino ? 'Agregando bloques aquí' : 'Toca para agregar bloques dentro'}`}
                  >
                    🔁 Repetir
                  </button>
                  <div className="flex items-center rounded-xl bg-white ring-1 ring-violet-200">
                    <button type="button" disabled={ejecutando} className="size-9 text-xl font-bold" onClick={() => onVeces(b.id, -1)} aria-label="Menos repeticiones">
                      −
                    </button>
                    <span className="w-8 text-center text-lg font-extrabold" aria-live="polite">
                      {b.veces}
                    </span>
                    <button type="button" disabled={ejecutando} className="size-9 text-xl font-bold" onClick={() => onVeces(b.id, 1)} aria-label="Más repeticiones">
                      +
                    </button>
                  </div>
                  <span className="text-sm font-semibold text-violet-700">veces</span>
                  <button type="button" disabled={ejecutando} onClick={() => onQuitar(b.id)} className="ml-auto size-9 rounded-full text-lg text-slate-500 hover:bg-rose-100" aria-label="Quitar bloque repetir">
                    ✕
                  </button>
                </div>
                <div className="min-h-14 rounded-xl bg-white/70 p-2">
                  {b.cuerpo.length ? (
                    <ListaBloques bloques={b.cuerpo} destino={destino} setDestino={setDestino} activo={activo} ejecutando={ejecutando} onQuitar={onQuitar} onVeces={onVeces} profundidad={profundidad + 1} />
                  ) : (
                    <p className="p-2 text-sm text-violet-500">{esDestino ? '👇 Toca bloques de la paleta para ponerlos aquí' : 'Vacío — toca «Repetir» para llenarlo'}</p>
                  )}
                </div>
              </div>
            </li>
          );
        }
        return (
          <li key={b.id}>
            <button
              type="button"
              disabled={ejecutando}
              onClick={() => onQuitar(b.id)}
              aria-label={`Paso ${k + 1}: ${op.etiqueta}. Toca para quitar`}
              className={`relative flex size-14 items-center justify-center rounded-2xl border-b-4 border-black/20 text-2xl text-white transition ${op.color} ${esActivo ? 'scale-110 ring-4 ring-yellow-300' : ''}`}
            >
              {op.icono}
              <span className="absolute -right-1 -top-1 flex size-5 items-center justify-center rounded-full bg-white text-[10px] font-bold text-slate-500 shadow" aria-hidden="true">
                ✕
              </span>
            </button>
          </li>
        );
      })}
    </ol>
  );
}

export default function LogicGame({ actividad, onComplete }) {
  const nivel = useMemo(() => parsearNivel(actividad), [actividad]);
  const disponibles = actividad.bloques || Object.keys(OPERACIONES);

  const [programa, setPrograma] = useState([]);
  const [destino, setDestino] = useState('main');
  const [ejecucion, setEjecucion] = useState(null); // { traza, victoria, paso }
  const [velocidad, setVelocidad] = useState('normal');
  const [modoPaso, setModoPaso] = useState(false);
  const [intentos, setIntentos] = useState(0);
  const [verPista, setVerPista] = useState(false);
  const [resultado, setResultado] = useState(null); // { victoria, estrellas, faltan }
  const temporizador = useRef(null);

  const usados = contarBloques(programa);
  const lleno = usados >= nivel.maxBloques;
  const pasoActual = ejecucion && ejecucion.paso >= 0 ? ejecucion.traza[ejecucion.paso] : null;
  const estado = pasoActual?.estado || estadoInicial(nivel);
  const ejecutando = Boolean(ejecucion) && !resultado;

  // Reproducción animada de la traza
  useEffect(() => {
    if (!ejecucion || resultado || modoPaso) return undefined;
    temporizador.current = setTimeout(() => avanzarPaso(), VELOCIDADES[velocidad]);
    return () => clearTimeout(temporizador.current);
  });

  function avanzarPaso() {
    if (!ejecucion || resultado) return;
    const siguiente = ejecucion.paso + 1;
    if (siguiente >= ejecucion.traza.length) {
      terminar(ejecucion);
      return;
    }
    const ev = ejecucion.traza[siguiente].evento;
    sonar(ev === 'choque' ? 'choque' : ev === 'luz-on' ? 'luz' : ev === 'vuelta' ? 'click' : 'paso');
    setEjecucion({ ...ejecucion, paso: siguiente });
  }

  function terminar(e) {
    const final = e.traza[e.traza.length - 1]?.estado || estadoInicial(nivel);
    const estrellas = calcularEstrellas(nivel, programa, e.victoria);
    setResultado({ victoria: e.victoria, estrellas, faltan: nivel.luces.length - final.encendidas.length });
    sonar(e.victoria ? 'victoria' : 'incorrecto');
  }

  const correr = (pasoAPaso = false) => {
    if (!programa.length) return;
    const r = ejecutar(nivel, programa);
    setIntentos((n) => n + 1);
    setResultado(null);
    setModoPaso(pasoAPaso);
    setEjecucion({ ...r, paso: -1 });
  };

  const reiniciar = () => {
    clearTimeout(temporizador.current);
    setEjecucion(null);
    setResultado(null);
    setModoPaso(false);
  };

  const agregar = (op) => {
    if (lleno || ejecutando) return;
    if (resultado) reiniciar();
    const dest = existe(programa, destino) ? destino : 'main';
    if (op === 'repetir' && dest !== 'main' && profundidadDe(programa, dest) >= PROFUNDIDAD_MAX) return;
    sonar('click');
    const bloque = op === 'repetir' ? { id: nuevoId(), op, veces: 2, cuerpo: [] } : { id: nuevoId(), op };
    setPrograma((p) => agregarEn(p, dest, bloque));
    if (op === 'repetir') setDestino(bloque.id);
  };

  return (
    <div className="tarjeta">
      {resultado?.victoria && <Confetti activo />}
      <Encabezado tipo="🤖 Lógica y robótica" titulo={actividad.titulo} instruccion={actividad.instruccion} />

      <div className="grid gap-5 lg:grid-cols-2">
        {/* Tablero */}
        <div>
          <RobotBoard nivel={nivel} estado={estado} evento={pasoActual?.evento} />
          <p className="mt-2 text-center text-sm font-semibold text-slate-600" aria-live="polite">
            💡 {estado.encendidas.length} / {nivel.luces.length} luces
            {pasoActual?.evento === 'choque' && ' · ¡Bonk! No se puede avanzar por ahí'}
            {pasoActual?.evento === 'sin-luz' && ' · Aquí no hay luz para encender'}
          </p>
        </div>

        {/* Editor */}
        <div className="flex flex-col gap-4">
          <section aria-label="Paleta de bloques">
            <p className="mb-2 text-sm font-bold text-slate-500">
              Bloques {destino !== 'main' && existe(programa, destino) && <span className="text-violet-600">→ dentro de «Repetir»</span>}
            </p>
            <div className="flex flex-wrap gap-2">
              {disponibles.map((op) => (
                <button
                  key={op}
                  type="button"
                  onClick={() => agregar(op)}
                  disabled={lleno || ejecutando}
                  className={`flex min-h-14 items-center gap-2 rounded-2xl border-b-4 border-black/20 px-3 font-bold text-white transition active:translate-y-0.5 disabled:opacity-40 ${OPERACIONES[op].color}`}
                >
                  <span className="text-2xl" aria-hidden="true">{OPERACIONES[op].icono}</span>
                  <span className="text-sm">{OPERACIONES[op].etiqueta}</span>
                </button>
              ))}
            </div>
          </section>

          <section aria-label="Mi programa" className="rounded-2xl bg-slate-50 p-3 ring-1 ring-slate-200">
            <div className="mb-2 flex items-center justify-between">
              <button
                type="button"
                onClick={() => setDestino('main')}
                className={`rounded-lg px-2 py-1 text-sm font-bold ${destino === 'main' || !existe(programa, destino) ? 'bg-sky-100 text-sky-700' : 'text-slate-500'}`}
              >
                📜 Mi programa
              </button>
              <span className={`chip ${lleno ? 'bg-rose-100 text-rose-700' : 'bg-white text-slate-600 ring-1 ring-slate-200'}`}>
                {usados}
                {Number.isFinite(nivel.maxBloques) && ` / ${nivel.maxBloques}`} bloques
              </span>
            </div>
            {programa.length ? (
              <ListaBloques
                bloques={programa}
                destino={destino}
                setDestino={setDestino}
                activo={ejecutando ? pasoActual?.id : null}
                ejecutando={ejecutando}
                onQuitar={(id) => {
                  if (resultado) reiniciar();
                  setPrograma((p) => quitar(p, id));
                }}
                onVeces={(id, d) => setPrograma((p) => cambiarVeces(p, id, d))}
              />
            ) : (
              <p className="py-4 text-center text-slate-400">Toca los bloques de colores para armar tu programa</p>
            )}
          </section>

          {/* Controles de ejecución */}
          <div className="flex flex-wrap gap-2">
            {!ejecucion ? (
              <>
                <Boton variante="exito" tamano="lg" className="flex-1" onClick={() => correr(false)} disabled={!programa.length}>
                  ▶️ Ejecutar
                </Boton>
                <Boton variante="secundario" tamano="lg" onClick={() => correr(true)} disabled={!programa.length} aria-label="Ejecutar paso a paso">
                  👣
                </Boton>
              </>
            ) : (
              <>
                {modoPaso && !resultado && (
                  <Boton variante="primario" tamano="lg" className="flex-1" onClick={avanzarPaso}>
                    👣 Siguiente paso
                  </Boton>
                )}
                <Boton variante="aviso" tamano="lg" className="flex-1" onClick={reiniciar}>
                  🔄 Reiniciar
                </Boton>
              </>
            )}
            <Boton
              variante="fantasma"
              tamano="lg"
              onClick={() => {
                reiniciar();
                setPrograma([]);
                setDestino('main');
              }}
              disabled={!programa.length}
              aria-label="Borrar todo el programa"
            >
              🗑️
            </Boton>
          </div>

          <div className="flex flex-wrap items-center gap-2 text-sm" role="group" aria-label="Velocidad">
            <span className="font-semibold text-slate-500">Velocidad:</span>
            {[
              ['lento', '🐢'],
              ['normal', '🚶'],
              ['rapido', '🐇'],
            ].map(([v, ic]) => (
              <button
                key={v}
                type="button"
                onClick={() => setVelocidad(v)}
                aria-pressed={velocidad === v}
                className={`rounded-xl px-3 py-1 text-lg ${velocidad === v ? 'bg-marca-100 ring-2 ring-marca-300' : 'bg-white ring-1 ring-slate-200'}`}
                aria-label={v}
              >
                {ic}
              </button>
            ))}
            {actividad.pista && (intentos >= 2 || verPista) && (
              <button type="button" onClick={() => setVerPista((v) => !v)} className="ml-auto font-bold text-amber-700 underline">
                💡 Pista
              </button>
            )}
          </div>
          {verPista && <p className="animate-entrar rounded-2xl bg-amber-50 p-3 text-amber-900">{actividad.pista}</p>}
        </div>
      </div>

      {/* Resultado */}
      {resultado && (
        <div
          role="status"
          aria-live="assertive"
          className={`mt-6 animate-entrar rounded-2xl p-4 ${resultado.victoria ? 'bg-emerald-100 text-emerald-900' : 'bg-amber-100 text-amber-900'}`}
        >
          {resultado.victoria ? (
            <div className="flex flex-wrap items-center gap-4">
              <span className="text-5xl" aria-hidden="true">🏆</span>
              <div className="flex-1">
                <p className="text-xl font-extrabold">¡Programa correcto!</p>
                <Estrellas cantidad={resultado.estrellas} />
                {resultado.estrellas < 3 && nivel.optimo && (
                  <p className="text-sm">Reto: ¿puedes lograrlo con solo {nivel.optimo} bloques? Prueba el bloque Repetir 🔁</p>
                )}
              </div>
              <div className="flex gap-2">
                {resultado.estrellas < 3 && (
                  <Boton variante="secundario" onClick={reiniciar}>
                    Mejorar
                  </Boton>
                )}
                <Boton variante="exito" onClick={() => onComplete({ aciertos: resultado.estrellas, total: 3, detalle: { bloques: usados, intentos } })} autoFocus>
                  Continuar
                </Boton>
              </div>
            </div>
          ) : (
            <div className="flex flex-wrap items-center gap-4">
              <span className="text-5xl" aria-hidden="true">🤔</span>
              <div className="flex-1">
                <p className="text-lg font-bold">
                  ¡Casi! {resultado.faltan === 1 ? 'Falta 1 luz' : `Faltan ${resultado.faltan} luces`}.
                </p>
                <p className="text-sm">Mira dónde se detuvo el robot y corrige tu programa. ¡Los programadores también se equivocan!</p>
              </div>
              <Boton variante="aviso" onClick={reiniciar}>
                Corregir
              </Boton>
              {intentos >= 5 && (
                <Boton variante="fantasma" onClick={() => onComplete({ aciertos: 0, total: 3, detalle: { bloques: usados, intentos, saltado: true } })}>
                  Saltar
                </Boton>
              )}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
