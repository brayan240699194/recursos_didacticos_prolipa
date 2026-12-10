// Vista previa de un juego en pareja para el docente: se juega de verdad, pero en una sala en memoria
// (sin conexión ni segundo dispositivo). La persona controla a los dos jugadores en los juegos por turnos;
// en los demás, el compañero aparece quieto. Nada se guarda.
import { useEffect, useMemo, useRef, useState } from 'react';
import { RotateCcw, X } from 'lucide-react';
import { JUEGOS } from '../pareja/juegos/index.js';
import { otroRol } from '../pareja/comunPareja.jsx';
import { configJuego, juegosDelGrado, presentarJuego } from '../../dominio/pareja/configPareja.js';
import { esVisible } from '../../dominio/contenido/visibilidad.js';
import { cerrarSalaPrueba, crearSalaPrueba, observarSalaPrueba, reiniciarSalaPrueba } from '../../aplicacion/salas.js';
import { btn, inp } from './compartido.jsx';

const JUGADORES = [
  { nombre: 'Jugador 1', avatar: '#2563eb', emoji: '🙂' },
  { nombre: 'Jugador 2', avatar: '#e11d48', emoji: '😎' },
];

const TITULO_FIN = { gano: '¡Ganó el jugador 1! 🏆', empate: '¡Empate! 🤝', pierdo: '¡Ganó el jugador 2! 🏆' };

export default function VistaPareja({ id, data, onCerrar }) {
  const modulo = useMemo(() => presentarJuego(JUEGOS[id], data), [id, data]);
  const grados = useMemo(() => (data.grados || []).filter(esVisible), [data]);
  const [gradoId, setGradoId] = useState(() => (grados.find((g) => juegosDelGrado(data, g.id).includes(id)) || grados[0])?.id);
  const [codigo, setCodigo] = useState('');
  const [sala, setSala] = useState(null);
  const [forzar, setForzar] = useState(false);
  const tInicio = useRef(Date.now());

  const nuevoContenido = () => modulo.contenido(data, gradoId, configJuego(data, id, gradoId));

  // Sala nueva al abrir o cambiar de grado (las preguntas dependen del grado).
  useEffect(() => {
    const cod = crearSalaPrueba(id, modulo.contenido(data, gradoId, configJuego(data, id, gradoId)), JUGADORES);
    tInicio.current = Date.now();
    setCodigo(cod);
    setForzar(false);
    const parar = observarSalaPrueba(cod, setSala);
    return () => {
      parar();
      cerrarSalaPrueba(cod);
    };
    // El contenido solo se vuelve a sortear al abrir, cambiar de grado o reiniciar.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [id, gradoId]);

  useEffect(() => {
    const alTeclear = (e) => e.key === 'Escape' && onCerrar();
    window.addEventListener('keydown', alTeclear);
    return () => window.removeEventListener('keydown', alTeclear);
  }, [onCerrar]);

  const reiniciar = () => {
    reiniciarSalaPrueba(codigo, nuevoContenido());
    tInicio.current = Date.now();
    setForzar(false);
  };

  const { Juego } = modulo;
  // En los juegos por turnos controla a quien le toca; en los demás, siempre al jugador 1.
  const rol = sala?.tabla ? sala.turno : 'j1';
  const fin = sala ? modulo.final(sala, 'j1', { forzar }) : null;

  return (
    <div className="fixed inset-0 z-50 flex flex-col overflow-y-auto bg-fondo" role="dialog" aria-modal="true" aria-label={`Vista previa: ${modulo.nombre}`}>
      <header className="sticky top-0 z-20 flex flex-wrap items-center gap-2 border-b border-borde bg-superficie px-3 py-2.5 sm:px-5">
        <span className="text-2xl" aria-hidden="true">
          {modulo.emoji}
        </span>
        <h2 className="mr-auto min-w-0 truncate font-display text-base font-black sm:text-lg">
          {modulo.nombre} <span className="font-sans text-sm font-bold text-suave">· vista previa</span>
        </h2>
        {grados.length > 1 && (
          <div className="w-40 sm:w-48">
            <select className={inp} value={gradoId} onChange={(e) => setGradoId(e.target.value)} aria-label="Grado con el que se prueba">
              {grados.map((g) => (
                <option key={g.id} value={g.id}>
                  {g.nombre}
                </option>
              ))}
            </select>
          </div>
        )}
        {!fin && (
          <button type="button" className={`${btn} border border-borde hover:bg-marca-50`} onClick={() => setForzar(true)} title="Muestra cómo termina la partida con lo jugado hasta ahora">
            Ver resultado
          </button>
        )}
        <button type="button" className={`${btn} border border-borde hover:bg-marca-50`} onClick={reiniciar}>
          <RotateCcw className="size-4" aria-hidden="true" /> Reiniciar
        </button>
        <button type="button" className="rounded-lg p-2 text-suave hover:bg-marca-50" onClick={onCerrar} aria-label="Cerrar la vista previa">
          <X className="size-5" />
        </button>
      </header>

      <main className="mx-auto w-full max-w-3xl space-y-3 px-3 py-4 sm:px-5">
        <div className={`flex items-center gap-3 rounded-2xl bg-linear-to-br ${modulo.gradiente} p-4 text-white`}>
          <span className="text-4xl" aria-hidden="true">
            {modulo.emoji}
          </span>
          <div className="min-w-0">
            <p className="font-black">{modulo.nombre}</p>
            <p className="text-sm font-semibold text-white/85">{modulo.descripcion}</p>
          </div>
        </div>
        <p className="rounded-xl bg-marca-50 px-3 py-2 text-sm font-semibold text-marca-700">
          Estás probando el juego tú solo: en los juegos por turnos controlas a los dos jugadores
          {sala?.tabla ? ` (ahora juega el jugador ${sala.turno === 'j1' ? '1' : '2'})` : ''}. No se guarda nada.
        </p>

        {sala &&
          (fin ? (
            <div className="tarjeta space-y-3 text-center">
              <p className="text-xl font-black">{TITULO_FIN[fin.res]}</p>
              <ul className="space-y-1 text-sm">
                {fin.filas.map((f) => (
                  <li key={f.rol} className="flex justify-between gap-3 rounded-lg bg-fondo px-3 py-2">
                    <span className="font-bold">{sala[f.rol]?.nombre}</span>
                    <span className="text-suave">
                      {f.valor}
                      {f.detalle ? ` · ${f.detalle}` : ''}
                    </span>
                  </li>
                ))}
              </ul>
              <button type="button" className={`${btn} bg-marca-600 text-white hover:bg-marca-700`} onClick={reiniciar}>
                Jugar otra vez
              </button>
            </div>
          ) : (
            <Juego key={sala.rev} sala={sala} rol={rol} yo={sala[rol]} rival={sala[otroRol(rol)]} codigo={codigo} listo tInicio={tInicio} setForzar={setForzar} onError={() => {}} />
          ))}
      </main>
    </div>
  );
}
