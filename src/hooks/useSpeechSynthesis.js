import { useCallback, useEffect, useRef, useState } from 'react';
import { useProgress } from '../context/ProgressContext.jsx';

// Texto a voz con speechSynthesis nativo. Las voces del sistema operativo
// (Windows, Android, iOS) funcionan SIN internet.

const synth = typeof window !== 'undefined' ? window.speechSynthesis : undefined;

function elegirVoz(lang) {
  const voces = synth?.getVoices() || [];
  const base = lang.slice(0, 2);
  return (
    voces.find((v) => v.lang === lang && v.localService) ||
    voces.find((v) => v.lang === lang) ||
    voces.find((v) => v.lang?.startsWith(base) && v.localService) ||
    voces.find((v) => v.lang?.startsWith(base)) ||
    null
  );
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
        u.rate = lento || vozLenta ? 0.65 : 0.9;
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
