// Lógica pura de «Separar en sílabas».
//   - cortar: una palabra → tocar entre las letras donde se corta en sílabas
//   - contar: una palabra → ¿cuántas sílabas tiene?
// El docente puede escribir sus palabras (con guiones, «ma-ri-po-sa», o sin ellos: se separan solas).

import { conDistractores, opcionDe, partidaAlternada, problemasRondas, rondasDe } from './rondasComun.js';

export { INTENTOS_RONDA } from './rondasComun.js';
export const MODOS = { mixto: 'Cortar y contar', cortar: 'Cortar en sílabas', contar: 'Contar sílabas' };
export const NIVELES = { facil: 'Fácil (palabras cortas)', medio: 'Medio (3 sílabas)', dificil: 'Difícil (largas, diptongos y hiatos)' };
export const MAX_LETRAS = 14;

/** Banco de palabras ya separadas a mano (la prueba comprueba que el separador automático coincide). */
export const BANCO = {
  facil: ['sol', 'pan', 'mar', 'sa-po', 'ca-sa', 'lu-na', 'me-sa', 'ma-no', 'pe-lo', 'pa-to', 'ga-to', 'so-pa', 'ro-sa', 'o-so', 'u-va', 'mo-no', 'a-la', 'ni-do', 'bo-ca', 'que-so', 'ni-ño', 'pla-to', 'li-bro', 'lá-piz', 'pa-pel'],
  medio: ['ca-mi-no', 'pe-lo-ta', 'za-pa-to', 'ven-ta-na', 'tor-tu-ga', 'co-ci-na', 'ma-ña-na', 'cua-der-no', 'hor-mi-ga', 'gui-ta-rra', 'ca-rri-to', 'ra-to-nes', 'pá-ja-ro', 'ba-ña-dor', 'ma-ri-po-sa', 'chi-me-ne-a'],
  dificil: ['e-le-fan-te', 'bi-ci-cle-ta', 'te-lé-fo-no', 'hi-po-pó-ta-mo', 'mur-cié-la-go', 'ca-ba-lli-to', 'di-no-sau-rio', 'ins-tru-men-to', 'ex-plo-ra-dor', 'za-na-ho-ria', 'he-li-cóp-te-ro', 'cho-co-la-te', 'pin-güi-no', 'ma-es-tro', 'po-e-ta', 'pa-ís', 'rí-o', 'le-ón', 'ba-úl', 'pa-ra-guas', 'llu-via', 'san-dí-a', 'ciu-dad'],
};

const VOCALES = 'aeiouáéíóúü';
const FUERTES = 'aeoáéó';
const DEBILES = 'iuüíú';
const CLUSTER_1 = 'pbfgckdt';
const esVocal = (u) => u.length === 1 && VOCALES.includes(u);

/** Divide en unidades: vocales sueltas y consonantes (ch, ll, rr, qu y gu+e/i cuentan como una). */
function unidades(p) {
  const u = [];
  for (let i = 0; i < p.length; i++) {
    const par = p.slice(i, i + 2);
    const sig = p[i + 2];
    if (['ch', 'll', 'rr'].includes(par)) { u.push(par); i++; }
    else if (par === 'qu') { u.push(par); i++; }
    else if (par === 'gu' && sig && 'eiéí'.includes(sig)) { u.push(par); i++; }
    else u.push(p[i]);
  }
  return u;
}

const clusterOk = (a, b) => a.length === 1 && b.length === 1 && CLUSTER_1.includes(a) && 'lr'.includes(b);
const hiato = (a, b) => (FUERTES.includes(a) && FUERTES.includes(b)) || (('íú'.includes(a) && FUERTES.includes(b)) || (FUERTES.includes(a) && 'íú'.includes(b)));

/** Separa una palabra en sílabas: «mariposa» → ['ma','ri','po','sa']. */
export function silabear(palabra) {
  const p = String(palabra || '').toLowerCase().replace(/[^a-záéíóúüñ]/g, '');
  const u = unidades(p);
  // posiciones (en unidades) donde empieza cada sílaba
  const cortes = [];
  const idxV = u.map((x, i) => (esVocal(x) ? i : -1)).filter((i) => i >= 0);
  for (let k = 0; k + 1 < idxV.length; k++) {
    const a = idxV[k];
    const b = idxV[k + 1];
    const entre = u.slice(a + 1, b);
    if (entre.length === 0) { if (hiato(u[a], u[b])) cortes.push(b); }
    else if (entre.length === 1) cortes.push(a + 1);
    else if (entre.length === 2) cortes.push(clusterOk(entre[0], entre[1]) ? a + 1 : a + 2);
    else cortes.push(clusterOk(entre.at(-2), entre.at(-1)) ? b - 2 : b - 1);
  }
  const sil = [];
  let ini = 0;
  for (const c of [...cortes, u.length]) { sil.push(u.slice(ini, c).join('')); ini = c; }
  return sil.filter(Boolean);
}

/** Palabra escrita por el docente: «ma-ri-po-sa» o «mariposa». */
export function parsearPalabra(texto) {
  const t = String(texto ?? '').trim().toLowerCase();
  if (!t || /[^a-záéíóúüñ-]/.test(t) || t.startsWith('-') || t.endsWith('-') || t.includes('--')) return null;
  const sil = t.includes('-') ? t.split('-') : silabear(t);
  const palabra = sil.join('');
  return palabra.length >= 2 && palabra.length <= MAX_LETRAS ? { palabra, silabas: sil } : null;
}

export function palabrasDe(actividad = {}) {
  const vistas = new Set();
  const out = [];
  for (const t of Array.isArray(actividad.palabras) ? actividad.palabras : []) {
    const p = parsearPalabra(t);
    if (p && !vistas.has(p.palabra)) { vistas.add(p.palabra); out.push(p); }
  }
  return out;
}

export function configDe(actividad = {}) {
  return { modo: opcionDe(actividad.modo, MODOS, 'mixto'), nivel: opcionDe(actividad.nivel, NIVELES, 'facil'), rondas: rondasDe(actividad), propias: palabrasDe(actividad) };
}

export function problemasSilabas(actividad = {}) {
  const out = [...problemasRondas(actividad)];
  for (const t of Array.isArray(actividad.palabras) ? actividad.palabras : []) {
    if (String(t ?? '').trim() && !parsearPalabra(t)) out.push(`«${String(t).trim()}» no se puede usar (solo letras, hasta ${MAX_LETRAS}; los guiones separan las sílabas, como ma-ri-po-sa)`);
  }
  return out;
}

/** Posiciones de corte dentro de la palabra: «ma-ri-po-sa» → [2, 4, 6]. */
export const cortesDe = (silabas) => silabas.slice(0, -1).reduce((acc, s) => [...acc, (acc.at(-1) ?? 0) + s.length], []);

function elegirPalabra(cfg, r) {
  const lista = cfg.propias.length ? cfg.propias : BANCO[cfg.nivel].map(parsearPalabra);
  return lista[Math.floor(r() * lista.length)];
}

export function generarRonda(modo, cfg, r = Math.random) {
  const { palabra, silabas } = elegirPalabra(cfg, r);
  // `guia`: en niveles fácil y medio se le dice al niño cuántas sílabas (y cortes) tiene la palabra
  const base = { id: `${modo}${palabra}`, palabra, silabas, cortes: cortesDe(silabas), guia: cfg.nivel !== 'dificil' };
  if (modo === 'cortar') return { ...base, tipo: 'cortar', pregunta: `Corta «${palabra}» en sílabas` };
  const n = silabas.length;
  return { ...base, tipo: 'contar', pregunta: `¿Cuántas sílabas tiene «${palabra}»?`, ...conDistractores(n, [1, 2, 3, 4, 5, n + 1, n - 1].filter((x) => x >= 1), 3, String, r) };
}

export function generarPartida(cfg, r = Math.random) {
  const modos = cfg.modo === 'mixto' ? ['cortar', 'contar'] : [cfg.modo];
  return partidaAlternada(modos, cfg.rondas, (m, rr) => generarRonda(m, cfg, rr), r);
}

/** Texto de ayuda al cortar: con `guia` dice cuántos cortes lleva la palabra. */
export function ayudaCortar(ronda) {
  if (!ronda.guia) return 'Toca entre las letras para poner un corte.';
  const c = ronda.cortes.length;
  if (c === 0) return 'Esta palabra tiene 1 sílaba: no lleva cortes. ¡Toca «Comprobar»!';
  return `Tiene ${c + 1} sílabas: pon ${c} corte${c > 1 ? 's' : ''}. Toca entre las letras.`;
}

/** Respuesta: índice (contar) o lista de cortes marcados (cortar). */
export function evaluarRespuesta(ronda, respuesta) {
  if (ronda.tipo === 'cortar') {
    const m = [...(respuesta || [])].sort((a, b) => a - b);
    return m.length === ronda.cortes.length && m.every((c, i) => c === ronda.cortes[i]);
  }
  return respuesta === ronda.correcta;
}

export function pistaRonda(ronda, respuesta) {
  if (ronda.tipo === 'contar') return 'Di la palabra despacio y da una palmada con cada golpe de voz.';
  const m = respuesta || [];
  if (m.length < ronda.cortes.length) return `Faltan cortes: la palabra tiene ${ronda.silabas.length} sílabas. Di la palabra despacio, con palmadas.`;
  if (m.length > ronda.cortes.length) return `Sobran cortes: la palabra tiene ${ronda.silabas.length} sílabas.`;
  return 'Tienes la cantidad correcta de cortes, pero alguno está en otro lugar. Di la palabra con palmadas.';
}

export const explicacionRonda = (ronda) => `${ronda.palabra} → ${ronda.silabas.join(' - ')}: ${ronda.silabas.length} sílaba${ronda.silabas.length > 1 ? 's' : ''}.`;
