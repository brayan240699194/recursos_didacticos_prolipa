import { useCallback, useEffect, useRef } from 'react';
import { useProgress } from '../../app/contexto/ProgressContext.jsx';
import { nuevoIdIntento } from '../../aplicacion/reportes.js';
import { armarIntento } from '../../dominio/progreso/puntaje.js';

/**
 * Mide cuánto tarda una actividad y reporta su resultado al docente.
 * `reiniciar` cambia cada vez que empieza una actividad nueva (o se repite): ahí arranca el reloj.
 * Devuelve `reportar({ leccion, actividad, indice, materia, resultado, practica })`, que calcula el puntaje
 * (sobre el máximo que fijó el docente, hasta 10) y lo envía. Devuelve el intento armado (o null).
 */
export function useReporteIntento(reiniciar) {
  const { perfil, reportarIntento } = useProgress();
  const inicio = useRef(Date.now());
  useEffect(() => {
    inicio.current = Date.now();
  }, [reiniciar]);

  return useCallback(
    ({ leccion, actividad, indice, materia, resultado, practica = false }) => {
      const intento = armarIntento({
        idCliente: nuevoIdIntento(),
        leccion,
        actividad,
        indice,
        materia,
        gradoId: perfil?.grado,
        inicio: inicio.current,
        fin: Date.now(),
        resultado,
        practica,
      });
      if (intento) reportarIntento?.(intento);
      return intento;
    },
    [perfil?.grado, reportarIntento],
  );
}
