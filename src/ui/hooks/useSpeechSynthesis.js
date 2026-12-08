import { useCallback, useEffect, useRef, useState } from 'react';
import { useProgress } from '../../app/contexto/ProgressContext.jsx';

// Texto a voz con speechSynthesis nativo. Las voces del sistema operativo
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

export function useSpeechSynthesis() {
  const { progreso } = useProgress();
  const vozLenta = progreso?.ajustes?.vozLenta;
  const [hablando, setHablando] = useState(false);
  const [, setVocesListas] = useState(0);
  const colaRef = useRef(0);

  useEffect(() => {
    if (!synth) return undefined;
    const alCambiar = () => setVocesListas((n) => n + 1);
    synth.addEventListener?.('voiceschanged', alCambiar);
    return () => {
      synth.removeEventListener?.('voiceschanged', alCambiar);
      synth.cancel();
    };
  }, []);

  /**
   * Lee un texto. Opciones: lang, lento, voz ('aguda'|'grave'|'normal'),
   * onPalabra(charIndex) para resaltar palabras, onFin().
   * Devuelve una promesa que se resuelve al terminar.
   */
  const hablar = useCallback(
    (texto, { lang = 'es-EC', lento = false, voz = 'normal', onPalabra, onFin } = {}) =>
      new Promise((resolve) => {
        if (!synth) {
          onFin?.();
          resolve(false);
          return;
        }
        const id = ++colaRef.current;
        const u = new SpeechSynthesisUtterance(texto);
        u.lang = lang;
        const v = elegirVoz(lang);
        if (v) u.voice = v;
        u.rate = lento || vozLenta ? 0.7 : 0.97;
        u.pitch = TONOS[voz] ?? 1;
        u.onboundary = (e) => {
          if (e.name === 'word' || e.name === undefined) onPalabra?.(e.charIndex);
        };
        const terminar = () => {
          if (id === colaRef.current) setHablando(false);
          onFin?.();
          resolve(true);
        };
        u.onend = terminar;
        u.onerror = terminar;
        setHablando(true);
        synth.speak(u);
      }),
    [vozLenta],
  );

  const cancelar = useCallback(() => {
    colaRef.current++;
    synth?.cancel();
    setHablando(false);
  }, []);

  return { soportado: Boolean(synth), hablando, hablar, cancelar };
}
