// Suavizado del cursor de la mano (lógica pura, sin DOM): filtro «One Euro» (Casiez et al., 2012).
// Quieto → filtra mucho (el cursor no tiembla). Rápido → casi no filtra (el cursor no se queda atrás).
// Es lo que hace que apuntar con el dedo se sienta fluido, a diferencia de un promedio fijo.

const alfa = (corte, dt) => {
  const tau = 1 / (2 * Math.PI * corte);
  return 1 / (1 + tau / dt);
};

/**
 * Crea un filtro para un valor. `filtrar(valor, tiempoMs)` devuelve el valor suavizado.
 * minCorte (Hz): suavizado en reposo (más bajo = más estable). beta: cuánto se relaja al moverse rápido.
 * Valores pensados para coordenadas normalizadas 0–1.
 */
export function crearFiltro({ minCorte = 1.4, beta = 6, corteDerivada = 1.2 } = {}) {
  let previo = null;
  let derivada = 0;
  let tPrevio = 0;
  return {
    filtrar(valor, t) {
      if (previo == null || !(t > tPrevio)) {
        previo = valor;
        tPrevio = t;
        derivada = 0;
        return valor;
      }
      const dt = Math.min(0.25, (t - tPrevio) / 1000);
      tPrevio = t;
      const d = (valor - previo) / dt;
      derivada += alfa(corteDerivada, dt) * (d - derivada);
      const corte = minCorte + beta * Math.abs(derivada);
      previo += alfa(corte, dt) * (valor - previo);
      return previo;
    },
    reiniciar() {
      previo = null;
      derivada = 0;
    },
  };
}

/**
 * Acerca `actual` a `objetivo` según el tiempo transcurrido (independiente de los fps de la pantalla).
 * tau (ms): tiempo para recorrer ~63 % de la distancia.
 */
export function acercar(actual, objetivo, dtMs, tau = 28) {
  return actual + (objetivo - actual) * (1 - Math.exp(-Math.max(0, dtMs) / tau));
}
