import { useCallback, useEffect, useRef, useState } from 'react';
import { useProgress } from '../../app/contexto/ProgressContext.jsx';
import { audioNatural } from '../../aplicacion/voz.js';
import { marcasDePalabras, palabraEnFraccion } from '../../dominio/voz/vozNatural.js';

// Texto a voz. Primero la voz natural (audio generado una vez con una voz neuronal y guardado en el
// dispositivo: aplicacion/voz.js); si no hay, speechSynthesis nativo: las voces del sistema operativo
// (Windows, Android, iOS) funcionan SIN internet.

const synth = typeof window !== 'undefined' ? window.speechSynthesis : undefined;

const CLAVE_VOZ = 'aa:voz:';

/** Puntaje de naturalidad: las voces neuronales/online suenan mucho menos robóticas que las locales del sistema. */
function puntaje(v, lang) {
  const n = `${v.name} ${v.voiceURI || ''}`.toLowerCase();
  let p = 0;
  if (/natural|neural/.test(n)) p += 100;
  if (/online/.test(n)) p += 40;
  if (/google/.test(n)) p += 60;
  if (/premium|enhanced|siri/.test(n)) p += 50;
  if (/andrea/.test(n) && /es-ec/i.test(v.lang || '')) p += 60; // Edge: «Microsoft Andrea Online (Natural) – Español (Ecuador)»
  if (v.lang === lang) p += 25;
  else if (v.lang?.replace('_', '-').startsWith(lang.slice(0, 2))) p += 10;
  if (/es-(mx|us|co|ec|ar|419)/i.test(v.lang || '') && lang.startsWith('es')) p += 8; // acento latino
  if (/espeak|compact|robot/.test(n)) p -= 80;
  return p;
}

/** Voces disponibles para un idioma, de la más natural a la menos. */
export function vocesDisponibles(lang) {
  const base = lang.slice(0, 2);
  return (synth?.getVoices() || [])
    .filter((v) => v.lang?.replace('_', '-').toLowerCase().startsWith(base))
    .sort((a, b) => puntaje(b, lang) - puntaje(a, lang));
}

export function guardarVoz(lang, nombre) {
  try {
    if (nombre) localStorage.setItem(CLAVE_VOZ + lang.slice(0, 2), nombre);
    else localStorage.removeItem(CLAVE_VOZ + lang.slice(0, 2));
  } catch { /* sin almacenamiento */ }
}
export const vozGuardada = (lang) => {
  try { return localStorage.getItem(CLAVE_VOZ + lang.slice(0, 2)) || ''; } catch { return ''; }
};

function elegirVoz(lang) {
  const lista = vocesDisponibles(lang);
  const guardada = vozGuardada(lang);
  return lista.find((v) => v.name === guardada) || lista[0] || null;
}

const TONOS = { aguda: 1.35, grave: 0.8, normal: 1 };

// ---------- Voz natural (audio generado y guardado; ver aplicacion/voz.js) ----------
// Si el audio natural tarda más que esto, habla el navegador; el audio queda guardado para la próxima vez.
const ESPERA_NATURAL_MS = 2500;
const audio = typeof Audio !== 'undefined' ? new Audio() : null;
// Todo lo que se dice pasa por una sola cola (como speechSynthesis), así las frases no se pisan.
let cola = Promise.resolve();
let generacion = 0; // cambia al cancelar: lo que estaba en la cola ya no suena
let detenerActual = null;

// iOS y algunos navegadores solo dejan sonar un audio «desbloqueado» por un toque del usuario:
// en el primer toque o tecla se reproduce un silencio con el mismo elemento.
const SILENCIO = 'data:audio/wav;base64,UklGRiQAAABXQVZFZm10IBAAAAABAAEAQB8AAEAfAAABAAgAZGF0YQAAAAA=';
if (audio && typeof window !== 'undefined') {
  const desbloquear = () => {
    window.removeEventListener('pointerdown', desbloquear, true);
    window.removeEventListener('keydown', desbloquear, true);
    if (audio.getAttribute('src')) return;
    audio.src = SILENCIO;
    audio.play().catch(() => {});
  };
  window.addEventListener('pointerdown', desbloquear, true);
  window.addEventListener('keydown', desbloquear, true);
}

const conTiempo = (promesa, ms) => Promise.race([promesa, new Promise((r) => setTimeout(() => r(null), ms))]);

/** Reproduce el audio natural. Resuelve true al terminar (o al cancelar) y false si no pudo empezar. */
function sonarAudio(blob, { rate, texto, onPalabra }) {
  return new Promise((resolve) => {
    const url = URL.createObjectURL(blob);
    const marcas = onPalabra ? marcasDePalabras(texto) : [];
    let empezo = false;
    let hecho = false;
    let reloj = 0;
    let ultima = -1;
    const fin = (ok) => {
      if (hecho) return;
      hecho = true;
      clearInterval(reloj);
      audio.onended = null;
      audio.onerror = null;
      detenerActual = null;
      URL.revokeObjectURL(url);
      resolve(ok);
    };
    detenerActual = () => {
      audio.pause();
      fin(true);
    };
    audio.onended = () => fin(true);
    audio.onerror = () => fin(empezo);
    audio.src = url;
    audio.playbackRate = rate;
    audio.preservesPitch = true;
    audio.play().then(() => {
      empezo = true;
      // Sin eventos de palabra: se estima cuál suena según el avance del audio (karaoke, tutor).
      if (marcas.length) {
        reloj = setInterval(() => {
          const d = audio.duration;
          if (!d || !Number.isFinite(d)) return;
          const c = palabraEnFraccion(marcas, audio.currentTime / d);
          if (c >= 0 && c !== ultima) {
            ultima = c;
            onPalabra(c);
          }
        }, 80);
      }
    }).catch(() => fin(false));
  });
}

/** Voz del navegador (sin internet; la calidad depende del dispositivo). */
function sonarNavegador(texto, { lang, lento, voz, onPalabra }) {
  return new Promise((resolve) => {
    if (!synth) {
      resolve(false);
      return;
    }
    const u = new SpeechSynthesisUtterance(texto);
    u.lang = lang;
    const v = elegirVoz(lang);
    if (v) u.voice = v;
    u.rate = lento ? 0.7 : 0.97;
    u.pitch = TONOS[voz] ?? 1;
    u.onboundary = (e) => {
      if (e.name === 'word' || e.name === undefined) onPalabra?.(e.charIndex);
    };
    const fin = () => {
      detenerActual = null;
      resolve(true);
    };
    u.onend = fin;
    u.onerror = fin;
    detenerActual = () => synth.cancel();
    synth.speak(u);
  });
}

function cancelarTodo() {
  generacion++;
  detenerActual?.();
  synth?.cancel();
}

export function useSpeechSynthesis() {
  const { progreso } = useProgress();
  const vozLenta = progreso?.ajustes?.vozLenta;
  const [hablando, setHablando] = useState(false);
  const [, setVocesListas] = useState(0);
  const pendientes = useRef(0);

  useEffect(() => {
    if (!synth) return cancelarTodo;
    const alCambiar = () => setVocesListas((n) => n + 1);
    synth.addEventListener?.('voiceschanged', alCambiar);
    return () => {
      synth.removeEventListener?.('voiceschanged', alCambiar);
      cancelarTodo();
    };
  }, []);

  /**
   * Lee un texto. Opciones: lang, lento, voz ('aguda'|'grave'|'normal'),
   * onPalabra(charIndex) para resaltar palabras, onFin().
   * Usa la voz natural si está disponible (y el usuario no eligió una voz del dispositivo);
   * si no, la del navegador. Devuelve una promesa que se resuelve al terminar.
   */
  const hablar = useCallback(
    (texto, { lang = 'es-EC', lento = false, voz = 'normal', onPalabra, onFin } = {}) => {
      const gen = generacion;
      const lentitud = Boolean(lento || vozLenta);
      // El audio natural se empieza a buscar ya, mientras suena lo anterior de la cola.
      const natural = audio && !vozGuardada(lang) ? audioNatural(texto, { lang, tono: voz }) : null;
      const pedido = Date.now();
      pendientes.current++;
      setHablando(true);
      const turno = cola.then(async () => {
        if (gen !== generacion) return false;
        const blob = natural ? await conTiempo(natural, Math.max(300, ESPERA_NATURAL_MS - (Date.now() - pedido))) : null;
        if (gen !== generacion) return false;
        if (blob && (await sonarAudio(blob, { rate: lentitud ? 0.78 : 1, texto, onPalabra }))) return true;
        if (gen !== generacion) return false;
        return sonarNavegador(texto, { lang, lento: lentitud, voz, onPalabra });
      }).catch(() => false);
      cola = turno;
      return turno.then((ok) => {
        pendientes.current = Math.max(0, pendientes.current - 1);
        if (!pendientes.current) setHablando(false);
        onFin?.();
        return ok;
      });
    },
    [vozLenta],
  );

  const cancelar = useCallback(() => {
    cancelarTodo();
    setHablando(false);
  }, []);

  return { soportado: Boolean(synth || audio), hablando, hablar, cancelar };
}
