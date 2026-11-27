// Genera src/tema-oscuro.css a partir de la paleta de Tailwind 4.
// Idea: en modo oscuro se "invierten" las escalas de color. Los fondos suaves (50–300) pasan a
// tonos oscuros (950–700) y los textos oscuros (700–950) a tonos claros. Los tonos medios (400–600),
// usados en botones y acentos, se conservan. La escala neutra (slate/gray) se invierte completa.
// Así TODOS los componentes funcionan en modo oscuro sin tocar sus clases.
// Uso: node scripts/generar-tema-oscuro.mjs
import { readFileSync, writeFileSync } from 'node:fs';

const tema = readFileSync('node_modules/tailwindcss/theme.css', 'utf8');
const colores = {};
for (const [, familia, tono, valor] of tema.matchAll(/--color-([a-z]+)-(\d+):\s*([^;]+);/g)) {
  (colores[familia] ||= {})[tono] = valor.trim();
}

const NEUTRAS = ['slate', 'gray', 'zinc', 'neutral', 'stone'];
const PARES_COLOR = { 50: 950, 100: 900, 200: 800, 300: 700, 700: 300, 800: 200, 900: 100, 950: 50 };
const PARES_NEUTROS = { ...PARES_COLOR, 400: 600, 600: 400 };

const lineas = [];
for (const [familia, tonos] of Object.entries(colores)) {
  const pares = NEUTRAS.includes(familia) ? PARES_NEUTROS : PARES_COLOR;
  for (const [desde, hacia] of Object.entries(pares)) {
    if (tonos[desde] && tonos[hacia]) lineas.push(`  --color-${familia}-${desde}: ${tonos[hacia]};`);
  }
}

writeFileSync(
  'src/tema-oscuro.css',
  `/* ARCHIVO GENERADO por scripts/generar-tema-oscuro.mjs — no editar a mano. */
/* Paleta invertida para el modo nocturno (ver explicación en el script). */
:root.oscuro {
${lineas.join('\n')}
}
`,
);
console.log(`✔ src/tema-oscuro.css generado (${lineas.length} variables).`);
