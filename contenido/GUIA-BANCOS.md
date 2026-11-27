# Guía para escribir bancos de contenido

Los bancos (`contenido/bancos/<grado>.json`) son la **fuente** de los minijuegos. El script
`scripts/generar-juegos.mjs` convierte cada banco en 4–5 juegos (globos o carrera, verdadero/falso,
conectar parejas, sopa de letras, memoria, ordenar…) y los agrega a `public/curriculo-data.json`.

Valida siempre con: `node scripts/validar-bancos.mjs contenido/bancos/<grado>.json`

## Formato

```json
{
  "grado": "g3",
  "materias": {
    "ciencia": {
      "tema": "Estados del agua",                        // ≤ 40 caracteres
      "preguntas": [                                     // EXACTAMENTE 5
        { "pregunta": "¿…?", "opciones": ["…", "…", "…"], "correcta": 1, "explicacion": "opcional" }
      ],                                                 // 3–4 opciones, cada una ≤ 28 caracteres; varía la posición de la correcta
      "afirmaciones": [                                  // EXACTAMENTE 5, al menos 2 verdaderas y 2 falsas
        { "texto": "≤ 100 caracteres", "verdadero": false, "explicacion": "opcional: por qué" }
      ],
      "pares": [["término", "definición breve"]],        // EXACTAMENTE 5; cada lado ≤ 24 caracteres; sin repetir
      "palabras": ["AGUA", "VAPOR", "HIELO", "NUBE", "LLUVIA", "RIO"],  // EXACTAMENTE 6; 3–10 letras, sin espacios ni números
      "secuencia": {                                     // OPCIONAL (solo si hay un orden natural: proceso, línea de tiempo)
        "titulo": "…", "instruccion": "Ordena…", "inicio": "Primero", "fin": "Último",
        "items": [{ "texto": "≤ 60", "dato": "opcional (año, fecha)" }]   // 4–6 en el ORDEN CORRECTO
      }
    },
    "ortografia": {
      "tema": "b y v",
      "palabras": [{ "correcta": "vaca", "incorrecta": "vaka", "pista": "🐄" }]  // EXACTAMENTE 8
    },
    "ingles": {
      "tema": "Clothes",
      "categoria": "Atrapa las prendas de vestir (clothes)",
      "vocabulario": [["shirt", "camisa"]],              // EXACTAMENTE 8; inglés: UNA palabra de 2–10 letras; cada lado ≤ 16
      "distractores": ["apple", "dog", "blue", "run", "house"],  // EXACTAMENTE 5 palabras en inglés que NO sean de la categoría
      "preguntas": [ … 5 … ],                            // gramática/vocabulario del nivel, mismas reglas
      "afirmaciones": [ … 4 … ]                          // EXACTAMENTE 4 (al menos 2 V y 2 F)
    }
  }
}
```

## Reglas de calidad (muy importantes)

1. **Exactitud:** solo datos verificables. Si dudas de una fecha o cifra, no la uses. Contexto: Ecuador.
2. **Nivel:** alineado con el currículo del MinEduc para ese grado. En 1.º–2.º usa frases muy cortas y palabras sencillas.
3. **Ortografía:** la palabra "incorrecta" debe ser un error plausible y **no** una palabra real con otro significado
   (evita pares como baca/vaca, tasa/taza, hola/ola). Usa minúsculas en "correcta".
4. **Sin repetir** lo que ya existe en `public/curriculo-data.json` para ese grado y asignatura: complementa el tema.
5. Español con tildes y signos correctos (¿ ¡). Opciones de respuesta cortas (≤ 28 caracteres).
6. Las palabras de la sopa de letras deben estar relacionadas con el tema y pueden llevar tilde (se quitan al generar).
