// Adaptador del puerto de IA (puertos/ia.js) sobre Google Gemini, 100 % desde el navegador.
// Si el modelo elegido falla (retirado, saturado o lento) prueba los modelos de respaldo.
const API = 'https://generativelanguage.googleapis.com/v1beta/models';
const RESPALDO = ['gemini-3.5-flash-lite', 'gemini-3.7-flash', 'gemini-2.5-flash'];

/** @type {import('../../puertos/ia.js').ProveedorIA} */
export async function generarTexto({ apiKey, modelo, sistema, partes, esquema, temperatura = 0.7, maxMs = 45000 }) {
  const modelos = [...new Set([modelo, ...RESPALDO])];
  let ultimo = 'sin respuesta';
  for (const m of modelos) {
    try {
      const r = await fetch(`${API}/${m}:generateContent`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'x-goog-api-key': apiKey },
        signal: AbortSignal.timeout(maxMs),
        body: JSON.stringify({
          systemInstruction: { parts: [{ text: sistema }] },
          contents: [{ role: 'user', parts: partes }],
          generationConfig: {
            temperature: temperatura,
            ...(esquema ? { responseMimeType: 'application/json', responseSchema: esquema } : {}),
          },
        }),
      });
      if (r.status === 400 || r.status === 401 || r.status === 403) {
        const j = await r.json().catch(() => ({}));
        throw Object.assign(new Error(j.error?.message || `La IA rechazó la solicitud (HTTP ${r.status}). Revisa la clave.`), { fatal: true });
      }
      if (!r.ok) {
        ultimo = `HTTP ${r.status}`;
        continue; // 404 modelo retirado, 429/503 saturado → siguiente modelo
      }
      const j = await r.json();
      const texto = j.candidates?.[0]?.content?.parts?.map((p) => p.text || '').join('') || '';
      if (!texto.trim()) {
        ultimo = 'respuesta vacía';
        continue;
      }
      return texto;
    } catch (e) {
      if (e.fatal) throw e;
      ultimo = e.name === 'TimeoutError' ? 'tardó demasiado' : e.message;
    }
  }
  throw new Error(`La IA no pudo responder (${ultimo}). Intenta de nuevo en un momento.`);
}
