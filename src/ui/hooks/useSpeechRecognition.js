import { useCallback, useEffect, useRef, useState } from 'react';

// Hook sobre la Web Speech API nativa del navegador (SpeechRecognition / webkitSpeechRecognition).
// No usa ningún servidor propio. IMPORTANTE (documentado en README):
//  - Chrome/Edge envían el audio a su servicio de reconocimiento → requieren internet,
//    SALVO que el navegador soporte reconocimiento en el dispositivo (processLocally),
//    que este hook activa automáticamente cuando el paquete de idioma está instalado.
//  - Safari (iOS/macOS) reconoce en el dispositivo en muchos idiomas.
//  - Firefox no lo soporta: la interfaz ofrece un "modo sin micrófono".

const SR = typeof window !== 'undefined' ? window.SpeechRecognition || window.webkitSpeechRecognition : undefined;

// Si un código regional (es-EC) no está soportado, se prueban alternativas.
const ALTERNATIVAS = { es: ['es-EC', 'es-419', 'es-MX', 'es-US', 'es-ES'], en: ['en-US', 'en-GB'] };

const MENSAJES = {
  'not-allowed': 'Necesito permiso para usar el micrófono. Pide ayuda a un adulto para activarlo.',
  'service-not-allowed': 'El navegador no permite usar el reconocimiento de voz aquí.',
  'audio-capture': 'No encuentro un micrófono conectado.',
  network: 'El reconocimiento de voz de este navegador necesita internet. Puedes usar el modo "¡Lo dije!".',
  'no-speech': 'No te escuché. Acércate al micrófono y habla fuerte y claro.',
  'language-not-supported': 'Este idioma no está disponible en el reconocedor de voz.',
};

async function intentarModoLocal(rec, lang) {
  // API experimental (Chrome reciente). Si no existe o falla, se usa el modo normal.
  try {
    if (typeof SR.available === 'function' && 'processLocally' in rec) {
      const estado = await SR.available({ langs: [lang], processLocally: true });
      if (estado === 'available') {
        rec.processLocally = true;
        return true;
      }
    }
  } catch {
    /* sin soporte en dispositivo */
  }
  return false;
}

export function useSpeechRecognition({ lang = 'es-EC', continuous = false } = {}) {
  const [escuchando, setEscuchando] = useState(false);
  const [textoFinal, setTextoFinal] = useState('');
  const [textoParcial, setTextoParcial] = useState('');
  const [error, setError] = useState(null);
  const [enDispositivo, setEnDispositivo] = useState(false);
  const recRef = useRef(null);
  const activoRef = useRef(false); // el usuario quiere seguir escuchando (modo continuo)
  const finalRef = useRef('');
  const langRef = useRef(lang);
  const intentosLangRef = useRef(0);
  const onFinRef = useRef(null);

  const soportado = Boolean(SR);

  const detenerInterno = useCallback(() => {
    activoRef.current = false;
    try {
      recRef.current?.stop();
    } catch {
      /* ya detenido */
    }
  }, []);

  useEffect(() => {
    langRef.current = lang;
    intentosLangRef.current = 0;
  }, [lang]);

  useEffect(() => () => {
    activoRef.current = false;
    try {
      recRef.current?.abort();
    } catch {
      /* ignorar */
    }
  }, []);

  const crear = useCallback(async () => {
    const rec = new SR();
    rec.lang = langRef.current;
    rec.continuous = continuous;
    rec.interimResults = true;
    rec.maxAlternatives = 3;
    setEnDispositivo(await intentarModoLocal(rec, langRef.current));

    rec.onresult = (e) => {
      let parcial = '';
      for (let i = e.resultIndex; i < e.results.length; i++) {
        const r = e.results[i];
        if (r.isFinal) finalRef.current = `${finalRef.current} ${r[0].transcript}`.trim();
        else parcial += r[0].transcript;
      }
      setTextoFinal(finalRef.current);
      setTextoParcial(parcial);
    };
    rec.onerror = (e) => {
      if (e.error === 'aborted') return;
      if (e.error === 'no-speech' && continuous && activoRef.current) return; // silencio en lectura larga: seguir
      if (e.error === 'language-not-supported') {
        const base = langRef.current.slice(0, 2);
        const lista = ALTERNATIVAS[base] || [];
        const siguiente = lista[intentosLangRef.current++];
        if (siguiente && siguiente !== langRef.current) {
          langRef.current = siguiente;
          recRef.current = null; // se recreará al reiniciar en onend
          return;
        }
      }
      activoRef.current = false;
      setError({ codigo: e.error, mensaje: MENSAJES[e.error] || 'Ocurrió un problema con el micrófono.' });
    };
    rec.onend = () => {
      // Chrome corta el reconocimiento tras unos segundos de silencio: en modo continuo lo reanudamos.
      if (activoRef.current && (continuous || !recRef.current)) {
        if (!recRef.current) {
          crear().then((nuevo) => {
            recRef.current = nuevo;
            try {
              nuevo.start();
            } catch {
              setEscuchando(false);
            }
          });
          return;
        }
        try {
          rec.start();
          return;
        } catch {
          /* no se pudo reanudar */
        }
      }
      activoRef.current = false;
      setEscuchando(false);
      setTextoParcial('');
      onFinRef.current?.(finalRef.current);
    };
    return rec;
  }, [continuous]);

  /** Empieza a escuchar. `onFin(transcripcion)` se llama cuando el reconocimiento termina. */
  const iniciar = useCallback(
    async (onFin) => {
      if (!SR) return;
      setError(null);
      finalRef.current = '';
      setTextoFinal('');
      setTextoParcial('');
      onFinRef.current = onFin || null;
      try {
        recRef.current?.abort();
      } catch {
        /* ignorar */
      }
      const rec = await crear();
      recRef.current = rec;
      activoRef.current = true;
      try {
        rec.start();
        setEscuchando(true);
      } catch {
        setError({ codigo: 'start', mensaje: 'No se pudo iniciar el micrófono. Intenta de nuevo.' });
        activoRef.current = false;
      }
    },
    [crear],
  );

  const reiniciar = useCallback(() => {
    finalRef.current = '';
    setTextoFinal('');
    setTextoParcial('');
    setError(null);
  }, []);

  return {
    soportado,
    escuchando,
    textoFinal,
    textoParcial,
    transcripcion: `${textoFinal} ${textoParcial}`.trim(),
    error,
    enDispositivo,
    iniciar,
    detener: detenerInterno,
    reiniciar,
  };
}
