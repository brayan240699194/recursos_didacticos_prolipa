// Control por inclinación (giroscopio) para los juegos de movimiento. Funciones puras, sin DOM ni React:
// calibra el punto neutro, aplica zona muerta, suaviza en el tiempo, limita la rapidez de cambio y compensa
// la orientación de la pantalla. El juego solo le pasa cada lectura (`beta`, `gamma`, ángulo de pantalla, instante).
import { inclinacionAEntrada } from './fisica.js';

const difAngulo = (a, b) => ((((a - b) % 360) + 540) % 360) - 180;
const limitar = (v, min, max) => Math.min(max, Math.max(min, v));

export const OPCIONES_INCLINACION = {
  sensibilidad: 40, // grados desde el punto neutro para llegar al máximo (más alto = más suave para niños)
  zonaMuerta: 0.14, // fracción del recorrido que se ignora (temblor de la mano)
  tauLectura: 0.08, // s · suavizado de la lectura cruda
  tauSalida: 0.1, // s · suavizado de la entrada ya calculada
  cambioMax: 5, // unidades de entrada por segundo como máximo (evita tirones)
  esperaMs: 300, // ms de postura estable para fijar el punto neutro
  toleranciaGrados: 5, // movimiento máximo durante la espera para considerarla «estable»
  dtMax: 0.1, // s · tope del intervalo entre lecturas (pausas de la pestaña)
};

/** Cerca de la vertical (beta ≈ ±90°) `gamma` se vuelve inestable: se atenúa su efecto (1 = normal, 0 = anulado). */
export function pesoLateral(beta) {
  const a = Math.abs(beta);
  if (a <= 65) return 1;
  if (a >= 88) return 0;
  const t = (88 - a) / 23;
  return t * t * (3 - 2 * t);
}

/**
 * Crea un control de inclinación con estado. `leer({ beta, gamma }, anguloPantalla, ahoraMs)` devuelve { ax, ay }
 * en -1..1 (siempre 0 mientras calibra). Recalibra solo si cambia el ángulo de la pantalla.
 */
export function crearControlInclinacion(opc = {}) {
  const o = { ...OPCIONES_INCLINACION, ...opc };
  let suave = null; // lectura suavizada { beta, gamma }
  let base = null; // punto neutro
  let ventana = null; // { t0, beta, gamma } inicio de la espera de calibración
  let salida = { ax: 0, ay: 0 };
  let ultimoT = null;
  let ultimoAngulo = null;

  const cero = () => {
    salida = { ax: 0, ay: 0 };
    return salida;
  };
  const recalibrar = () => {
    base = null;
    ventana = null;
    cero();
  };
  const reiniciar = () => {
    suave = null;
    ultimoT = null;
    ultimoAngulo = null;
    recalibrar();
  };

  function leer(lectura, anguloPantalla = 0, ahoraMs = 0) {
    if (!lectura || lectura.beta == null || lectura.gamma == null || !Number.isFinite(lectura.beta) || !Number.isFinite(lectura.gamma)) return salida;
    const dt = ultimoT == null ? 0.016 : limitar((ahoraMs - ultimoT) / 1000, 0.001, o.dtMax);
    ultimoT = ahoraMs;
    if (ultimoAngulo != null && ultimoAngulo !== anguloPantalla) {
      // Al girar la pantalla los ejes cambian: se vuelve a fijar el punto neutro.
      suave = null;
      recalibrar();
    }
    ultimoAngulo = anguloPantalla;

    const k = 1 - Math.exp(-dt / o.tauLectura);
    suave = suave
      ? { beta: suave.beta + difAngulo(lectura.beta, suave.beta) * k, gamma: suave.gamma + difAngulo(lectura.gamma, suave.gamma) * k }
      : { beta: lectura.beta, gamma: lectura.gamma };

    if (!base) {
      if (!ventana || Math.abs(difAngulo(suave.beta, ventana.beta)) > o.toleranciaGrados || Math.abs(difAngulo(suave.gamma, ventana.gamma)) > o.toleranciaGrados) {
        ventana = { t0: ahoraMs, beta: suave.beta, gamma: suave.gamma }; // se movió: vuelve a esperar
      }
      if (ahoraMs - ventana.t0 < o.esperaMs) return cero();
      base = { beta: suave.beta, gamma: suave.gamma };
    }

    // gamma pierde fiabilidad cerca de la vertical: se atenúa su desviación respecto al neutro.
    const w = pesoLateral(suave.beta);
    const efectiva = { beta: suave.beta, gamma: base.gamma + difAngulo(suave.gamma, base.gamma) * w };
    const crudo = inclinacionAEntrada(efectiva, base, anguloPantalla, o.sensibilidad, o.zonaMuerta);

    // Suavizado exponencial de la salida y límite de cambio por segundo.
    const ks = 1 - Math.exp(-dt / o.tauSalida);
    const tope = o.cambioMax * dt;
    const avanza = (actual, meta) => actual + limitar((meta - actual) * ks, -tope, tope);
    salida = { ax: avanza(salida.ax, crudo.ax), ay: avanza(salida.ay, crudo.ay) };
    if (Math.abs(salida.ax) < 0.005) salida.ax = 0;
    if (Math.abs(salida.ay) < 0.005) salida.ay = 0;
    return salida;
  }

  return { leer, recalibrar, reiniciar, calibrado: () => !!base, entrada: () => salida, anular: cero };
}
