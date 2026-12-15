// Voz natural: busca (o pide generar una sola vez) el audio de un texto con la voz neuronal.
// Devuelve null si no se puede (sin conexión, sin sesión, idioma sin voz, servidor sin configurar):
// entonces ui/hooks/useSpeechSynthesis.js habla con la voz del navegador, como siempre.
import * as api from '../adaptadores/api/vozApi.js';
import { local } from '../adaptadores/local/almacenamiento.js';
import { claveVoz } from '../dominio/voz/vozNatural.js';
import { leerSesionPanel, leerToken } from './cuentas.js';

const PAUSA_MS = 5 * 60 * 1000; // tras una falla del servidor, no insistir por un rato (solo lo guardado)
let pausaHasta = 0;
const enCurso = new Map(); // huella → promesa: dos pantallas que piden lo mismo esperan la misma

/** Sesión Prolipa activa: la del panel del docente o la del perfil del estudiante. */
const tokenActual = () => leerSesionPanel()?.token || leerToken(local.get('perfil-activo', null)) || null;

/**
 * Audio (Blob MP3) con la voz natural para `texto`, o null.
 * @param {string} texto
 * @param {{ lang?: string, tono?: 'normal'|'aguda'|'grave' }} [opciones]
 */
export async function audioNatural(texto, { lang = 'es-EC', tono = 'normal' } = {}) {
  const clave = claveVoz(texto, lang, tono);
  if (!clave) return null;
  const huella = await api.huellaDeClave(clave);
  if (!huella) return null;
  if (enCurso.has(huella)) return enCurso.get(huella);
  const promesa = (async () => {
    const pausado = Date.now() < pausaHasta;
    const guardado = await api.audioGuardado(huella, { soloLocal: pausado });
    if (guardado || pausado) return guardado;
    const token = tokenActual();
    if (!token) return null;
    try {
      return await api.generarAudio(huella, { texto, lang, tono }, token);
    } catch (e) {
      if (!e?.estado || e.estado >= 500) pausaHasta = Date.now() + PAUSA_MS;
      return null;
    }
  })().finally(() => enCurso.delete(huella));
  enCurso.set(huella, promesa);
  return promesa;
}
