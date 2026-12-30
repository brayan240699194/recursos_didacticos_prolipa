// ============================================================================
//  Generador de juegos → public/curriculo-data.json
//  1) Alinea las asignaturas con la malla del MinEduc (EGB y tronco común del BGU).
//  2) Para cada asignatura de cada grado completa hasta JUEGOS_POR_MATERIA juegos:
//     · Matemática, Lengua de señas y Pensamiento: generados por código
//       (respuestas calculadas).
//     · Resto: a partir de los bancos de contenido en contenido/bancos/<grado>.json.
//  Es idempotente: borra y vuelve a crear la unidad "Zona de juegos" de cada grado.
//  Uso: node scripts/generar-juegos.mjs   (luego: npm run validate:data)
// ============================================================================
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { aleatorioConSemilla, generarEjercicio } from '../src/dominio/juegos/calculo.js';

const RUTA = 'public/curriculo-data.json';
const JUEGOS_POR_MATERIA = 5;
const data = JSON.parse(readFileSync(RUTA, 'utf8'));
const avisos = [];

// ---------------------------------------------------------------------------
// 1) Alineación curricular
// ---------------------------------------------------------------------------
const MATERIAS_NUEVAS = [
  { id: 'fisica', nombre: 'Física', icono: '⚛️', color: '#0284c7', descripcion: 'Movimiento, fuerzas, energía, ondas y electricidad (Bachillerato).' },
  { id: 'quimica', nombre: 'Química', icono: '🧪', color: '#059669', descripcion: 'Materia, átomos, reacciones y química orgánica (Bachillerato).' },
  { id: 'biologia', nombre: 'Biología', icono: '🧬', color: '#16a34a', descripcion: 'Célula, genética, evolución y ecología (Bachillerato).' },
  { id: 'historia', nombre: 'Historia', icono: '📜', color: '#9333ea', descripcion: 'De las civilizaciones antiguas al mundo contemporáneo (Bachillerato).' },
  { id: 'civica', nombre: 'Educación para la Ciudadanía', icono: '⚖️', color: '#0f766e', descripcion: 'Constitución, Estado, democracia y derechos humanos (Bachillerato).' },
  { id: 'filosofia', nombre: 'Filosofía', icono: '💭', color: '#6d28d9', descripcion: 'Pensamiento crítico, lógica, ética y grandes filósofos (1.º y 2.º BGU).' },
  { id: 'emprendimiento', nombre: 'Emprendimiento y Gestión', icono: '💼', color: '#b45309', descripcion: 'Ideas de negocio, costos, marketing y plan de negocios (2.º y 3.º BGU).' },
];
for (const m of MATERIAS_NUEVAS) if (!data.materias.some((x) => x.id === m.id)) data.materias.push(m);

// Nombres oficiales de las asignaturas del MinEduc
const renombrar = {
  comunicacion: { nombre: 'Lengua y Literatura', descripcion: 'Lectura, escritura, comprensión y literatura.' },
  ciencia: { nombre: 'Ciencias Naturales', descripcion: 'Seres vivos, cuerpo humano, materia, energía y ambiente.' },
  sociales: { descripcion: 'Familia, comunidad, historia y geografía del Ecuador y el mundo.' },
  robotica: { nombre: 'Lógica y Robótica' },
};
for (const m of data.materias) Object.assign(m, renombrar[m.id] || {});

// Lecciones de Bachillerato que pertenecen a asignaturas propias del tronco común
const reubicar = {
  'bgu1-l2': 'fisica',
  'bgu1-l4': 'historia',
  'bgu1-l5': 'civica',
  'bgu2-l2': 'quimica',
  'bgu2-l3': 'biologia',
  'bgu2-l5': 'emprendimiento',
  'bgu3-l3': 'biologia',
};
for (const g of data.grados) for (const u of g.unidades) for (const l of u.lecciones) if (reubicar[l.id]) l.modulo = reubicar[l.id];

for (const [id, nombre, icono, modulo] of [
  ['fisico', 'Mente física', '⚛️', 'fisica'],
  ['quimico', 'Alquimista', '🧪', 'quimica'],
  ['bilogo', 'Biólogo', '🧬', 'biologia'],
  ['filosofo', 'Pensador', '💭', 'filosofia'],
  ['emprendedor', 'Emprendedor', '💼', 'emprendimiento'],
])
  if (!data.insignias.some((i) => i.id === id)) data.insignias.push({ id, nombre, icono, descripcion: `Completa 2 lecciones de ${data.materias.find((m) => m.id === modulo).nombre}`, criterio: { tipo: 'modulo', modulo, valor: 2 } });

// Asignaturas por grado (malla de referencia). Las de "banco" necesitan contenido/bancos/<grado>.json.
const EGB_ELEMENTAL = ['comunicacion', 'ortografia', 'matematica', 'ciencia', 'sociales', 'ingles', 'senas', 'robotica', 'pensamiento', 'emocional', 'finanzas'];
const PLAN = {
  g1: [...EGB_ELEMENTAL.filter((m) => m !== 'sociales'), 'ciudadania'],
  g2: [...EGB_ELEMENTAL, 'ecologia'],
  g3: [...EGB_ELEMENTAL, 'ia'],
  g4: [...EGB_ELEMENTAL],
  g5: [...EGB_ELEMENTAL, 'ciudadania'],
  g6: [...EGB_ELEMENTAL, 'ecologia'],
  g7: [...EGB_ELEMENTAL, 'ia'],
  g8: ['comunicacion', 'matematica', 'ciencia', 'sociales', 'ingles', 'robotica', 'ciudadania'],
  g9: ['comunicacion', 'matematica', 'ciencia', 'sociales', 'ingles', 'robotica', 'finanzas'],
  g10: ['comunicacion', 'matematica', 'ciencia', 'sociales', 'ingles', 'robotica', 'ia'],
  bgu1: ['comunicacion', 'matematica', 'fisica', 'quimica', 'biologia', 'historia', 'civica', 'filosofia', 'ingles'],
  bgu2: ['comunicacion', 'matematica', 'fisica', 'quimica', 'biologia', 'historia', 'civica', 'filosofia', 'ingles', 'emprendimiento'],
  bgu3: ['comunicacion', 'matematica', 'fisica', 'quimica', 'biologia', 'historia', 'civica', 'ingles', 'emprendimiento', 'ia', 'emocional'],
};

// ---------------------------------------------------------------------------
// Utilidades
// ---------------------------------------------------------------------------
const hash = (s) => [...s].reduce((h, c) => (h * 31 + c.charCodeAt(0)) >>> 0, 7);
const barajar = (arr, r) => {
  const a = [...arr];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(r() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
};
const entre = (a, b, r) => a + Math.floor(r() * (b - a + 1));
/** Pregunta con la correcta en una posición aleatoria. */
const pregunta = (texto, correcta, distractores, r, explicacion) => {
  const opciones = barajar([String(correcta), ...distractores.map(String)], r);
  return { pregunta: texto, opciones, correcta: opciones.indexOf(String(correcta)), ...(explicacion ? { explicacion } : {}) };
};
const distractoresNum = (x, r, { min = 0 } = {}) => {
  const set = new Set();
  for (const d of barajar([1, -1, 2, -2, 10, -10, 3, 5], r)) {
    const v = x + d;
    if (v >= min && v !== x) set.add(v);
    if (set.size === 3) break;
  }
  return [...set];
};

// ---------------------------------------------------------------------------
// 2a) Matemática (procedural, por grado)
// ---------------------------------------------------------------------------
const MAT = {
  1: { modo: 'suma', rango: [1, 5], seg: 90, meta: 8 },
  2: { modo: 'suma', rango: [1, 10], seg: 75, meta: 10 },
  3: { modo: 'resta', rango: [5, 50], seg: 60, meta: 10 },
  4: { modo: 'multiplicacion', rango: [2, 10], seg: 60, meta: 12 },
  5: { modo: 'division', rango: [2, 10], seg: 60, meta: 10 },
  6: { modo: 'mixto', rango: [2, 12], seg: 60, meta: 12 },
  7: { modo: 'enteros', rango: [1, 15], seg: 60, meta: 10 },
  8: { modo: 'enteros', rango: [1, 25], seg: 60, meta: 12 },
  9: { modo: 'potencias', rango: [2, 12], seg: 60, meta: 10 },
  10: { modo: 'ecuaciones', rango: [1, 9], seg: 90, meta: 8 },
  11: { modo: 'porcentajes', rango: [4, 60], seg: 60, meta: 10 },
  12: { modo: 'raices', rango: [2, 20], seg: 60, meta: 10 },
  13: { modo: 'ecuaciones', rango: [1, 12], seg: 90, meta: 10 },
};

function juegosMatematica(n, r) {
  const c = MAT[n];
  const ej = () => generarEjercicio(c.modo, { min: c.rango[0], max: c.rango[1] }, r);
  const lista = [];
  // Preguntas (carrera)
  const preguntas = Array.from({ length: 5 }, () => {
    const e = ej();
    const texto = c.modo === 'ecuaciones' ? `Si ${e.texto.split('  →')[0]}, ¿cuánto vale x?` : `¿Cuánto es ${e.texto}?`;
    return pregunta(texto, e.respuesta, distractoresNum(e.respuesta, r, { min: n <= 6 ? 0 : -999 }), r);
  });
  lista.push({ tipo: 'carrera', titulo: 'Carrera matemática', rival: 9, preguntas });
  // Verdadero o falso
  lista.push({
    tipo: 'desliza',
    titulo: '¿Está bien el resultado?',
    afirmaciones: Array.from({ length: 6 }, (_, k) => {
      const e = ej();
      const bien = k % 2 === 0;
      const mostrado = bien ? e.respuesta : e.respuesta + (r() < 0.5 ? 1 : -1) * entre(1, 3, r);
      const op = e.texto.includes('x = ?') ? e.texto.replace('→  x = ?', `→  x = ${mostrado}`) : `${e.texto} = ${mostrado}`;
      return { texto: op, verdadero: bien, ...(bien ? {} : { explicacion: `La respuesta correcta es ${e.respuesta}.` }) };
    }).sort(() => r() - 0.5),
  });
  return lista;
}
// ---------------------------------------------------------------------------
// 2c) Lengua de señas (a partir de las señas del grado)
// ---------------------------------------------------------------------------
const NOMBRE_DEDO = { pulgar: 'pulgar', indice: 'índice', medio: 'medio', anular: 'anular', menique: 'meñique' };
const resumenDedos = (s) => {
  const arriba = Object.keys(NOMBRE_DEDO).filter((d) => Number(s.dedos[d]) === 1).map((d) => NOMBRE_DEDO[d]);
  if (!arriba.length) return 'Puño cerrado';
  if (arriba.length === 5) return 'Mano abierta';
  return `${arriba.join(' + ')} arriba`.replace(/^./, (c) => c.toUpperCase());
};
function juegosSenas(senas, r) {
  const lista = [];
  const unicas = senas.filter((s, i) => senas.findIndex((x) => resumenDedos(x) === resumenDedos(s)) === i);
  lista.push({ tipo: 'unir', titulo: 'Une cada seña con su forma', pares: unicas.slice(0, 5).map((s) => [s.nombre, resumenDedos(s)]) });
  lista.push({
    tipo: 'carrera',
    titulo: '¿Qué seña es?',
    preguntas: unicas.slice(0, 5).map((s) => pregunta(`¿Qué seña se hace así: ${resumenDedos(s).toLowerCase()}?`, s.nombre, barajar(unicas.filter((x) => x !== s), r).slice(0, 2).map((x) => x.nombre), r)),
  });
  lista.push({
    tipo: 'desliza',
    titulo: '¿Verdadero o falso? Señas',
    afirmaciones: barajar(unicas, r)
      .slice(0, 5)
      .map((s, k) => {
        const dedos = Object.keys(NOMBRE_DEDO).filter((d) => s.dedos[d] != null);
        const d = dedos[entre(0, dedos.length - 1, r)];
        const arriba = Number(s.dedos[d]) === 1;
        const afirmo = k % 2 === 0 ? arriba : !arriba;
        return { texto: `En la seña «${s.nombre}», el dedo ${NOMBRE_DEDO[d]} está ${afirmo ? 'extendido' : 'doblado'}.`, verdadero: afirmo === arriba, explicacion: `«${s.nombre}»: ${resumenDedos(s).toLowerCase()}.` };
      }),
  });
  lista.push({ tipo: 'memoria', titulo: 'Memoria de señas', pares: unicas.slice(0, 4).map((s) => [s.emoji ? `${s.emoji} ${s.nombre}` : s.nombre, resumenDedos(s)]) });
  return lista;
}

// ---------------------------------------------------------------------------
// 2d) Desarrollo del pensamiento (procedural)
// ---------------------------------------------------------------------------
const ANIMALES = [['🐶', 'perro'], ['🐱', 'gato'], ['🐮', 'vaca'], ['🐸', 'rana'], ['🐢', 'tortuga'], ['🦜', 'loro'], ['🐴', 'caballo'], ['🐧', 'pingüino']];
function juegosPensamiento(n, r) {
  return [
    { tipo: 'memoria', titulo: 'Memoria de animales', instruccion: 'Encuentra cada animal con su nombre.', pares: barajar(ANIMALES, r).slice(0, n <= 2 ? 4 : 6) },
  ];
}

// ---------------------------------------------------------------------------
// 2e) Juegos a partir de bancos de contenido
// ---------------------------------------------------------------------------
function juegosBanco(id, b, n, r) {
  const joven = n >= 8;
  if (id === 'ortografia') {
    const ps = b.palabras;
    return [
      { tipo: 'carrera', titulo: '¿Cuál está bien escrita?', preguntas: barajar(ps, r).slice(0, 5).map((p) => pregunta(`¿Cuál está bien escrita? ${p.pista}`, p.correcta, [p.incorrecta], r)) },
      { tipo: 'sopa-letras', titulo: `Sopa de letras: ${b.tema}`, palabras: ps.slice(0, 6).map((p) => p.correcta), nivel: n <= 3 ? 'facil' : 'medio' },
      { tipo: 'memoria', titulo: 'Memoria de palabras', pares: ps.slice(0, 5).map((p) => [p.pista, p.correcta]) },
    ];
  }
  if (id === 'ingles') {
    const v = b.vocabulario;
    return [
      { tipo: 'unir', titulo: `Match: ${b.tema}`, idioma: 'en-US', pares: v.slice(0, 5) },
      { tipo: 'carrera', titulo: `${b.tema} race`, idioma: 'en-US', preguntas: b.preguntas },
      { tipo: 'sopa-letras', titulo: `Word search: ${b.tema}`, idioma: 'en-US', palabras: v.slice(0, 6).map(([en]) => en), nivel: joven ? 'dificil' : 'medio' },
      { tipo: 'desliza', titulo: 'True or false?', afirmaciones: b.afirmaciones },
      { tipo: 'memoria', titulo: 'Memory', idioma: 'en-US', pares: v.slice(2, 7) },
    ];
  }
  const lista = [
    { tipo: 'carrera', titulo: `Carrera: ${b.tema}`, preguntas: b.preguntas },
    { tipo: 'desliza', titulo: `¿Verdadero o falso? ${b.tema}`, afirmaciones: b.afirmaciones },
    { tipo: 'unir', titulo: `Conecta: ${b.tema}`, pares: b.pares },
    { tipo: 'sopa-letras', titulo: `Sopa de letras: ${b.tema}`, palabras: b.palabras, nivel: n <= 3 ? 'facil' : n <= 7 ? 'medio' : 'dificil' },
  ];
  lista.push({ tipo: 'memoria', titulo: `Memoria: ${b.tema}`, pares: b.pares.slice(0, 5) });
  return lista;
}

// ---------------------------------------------------------------------------
// 3) Construcción de la "Zona de juegos" de cada grado
// ---------------------------------------------------------------------------
const XP = (n) => (n <= 3 ? 20 : n <= 7 ? 25 : 30);
let creados = 0;
const resumen = [];
for (const g of data.grados) {
  g.unidades = g.unidades.filter((u) => u.id !== `${g.id}-juegos`); // idempotente
  const plan = PLAN[g.id] || [];
  const bancoPath = `contenido/bancos/${g.id}.json`;
  const bancos = existsSync(bancoPath) ? JSON.parse(readFileSync(bancoPath, 'utf8')).materias : {};
  const n = g.numero;
  const lecciones = [];
  const fila = [];

  for (const materia of plan) {
    const existentes = g.unidades.flatMap((u) => u.lecciones).filter((l) => l.modulo === materia);
    const ya = existentes.reduce((s, l) => s + l.actividades.length, 0);
    const faltan = Math.max(2, JUEGOS_POR_MATERIA - ya); // al menos 2 juegos nuevos para dar variedad
    const r = aleatorioConSemilla(hash(`${g.id}:${materia}`));
    const tiposYa = new Set(existentes.flatMap((l) => l.actividades.map((a) => a.tipo)));
    let candidatos = [];
    let tema = '';

    if (materia === 'matematica') [candidatos, tema] = [juegosMatematica(n, r), 'Juegos de números'];
    else if (materia === 'senas') {
      const senas = existentes.flatMap((l) => l.actividades).find((a) => a.tipo === 'senas')?.senas;
      if (senas) [candidatos, tema] = [juegosSenas(senas, r), 'Juegos de señas'];
    } else if (materia === 'pensamiento') [candidatos, tema] = [juegosPensamiento(n, r), 'Retos mentales'];
    else if (bancos[materia]) [candidatos, tema] = [juegosBanco(materia, bancos[materia], n, r), bancos[materia].tema];

    if (!candidatos.length) {
      fila.push(`${materia}:${ya}`);
      if (!existentes.length || ya < JUEGOS_POR_MATERIA) avisos.push(`${g.id} › ${materia}: sin banco de contenido (tiene ${ya} actividades)`);
      continue;
    }
    // Prioriza tipos de juego que la asignatura todavía no tiene (más variedad)
    const nuevos = [...candidatos.filter((a) => !tiposYa.has(a.tipo)), ...candidatos.filter((a) => tiposYa.has(a.tipo))].slice(0, faltan);
    // Reparte en lecciones de 2–3 juegos
    const grupos = nuevos.length <= 3 ? [nuevos] : [nuevos.slice(0, Math.ceil(nuevos.length / 2)), nuevos.slice(Math.ceil(nuevos.length / 2))];
    const icono = data.materias.find((m) => m.id === materia)?.icono || '🎮';
    grupos.forEach((acts, k) =>
      lecciones.push({ id: `${g.id}-jg-${materia}-${k + 1}`, titulo: grupos.length > 1 ? `${tema} · ${k === 0 ? 'Nivel 1' : 'Nivel 2'}` : tema, icono, modulo: materia, xp: XP(n), monedas: 6, desbloqueada: true, actividades: acts }),
    );
    creados += nuevos.length;
    fila.push(`${materia}:${ya}+${nuevos.length}`);
  }
  if (lecciones.length) g.unidades.push({ id: `${g.id}-juegos`, titulo: 'Zona de juegos', descripcion: 'Más juegos para practicar cada asignatura.', icono: '🎮', lecciones });
  resumen.push(`${g.id.padEnd(5)} ${fila.join('  ')}`);
}

data.version = '1.5.0';
writeFileSync(RUTA, `${formatear(data)}\n`);
console.log(resumen.join('\n'));
console.log(`\n✔ ${creados} juegos generados.`);
avisos.forEach((a) => console.warn(`⚠ ${a}`));

// Formato compacto y legible para el equipo editorial
function enLinea(x) {
  return Array.isArray(x) ? `[${x.map(enLinea).join(', ')}]` : x && typeof x === 'object' ? `{ ${Object.entries(x).map(([k, y]) => `${JSON.stringify(k)}: ${enLinea(y)}`).join(', ')} }` : JSON.stringify(x);
}
function formatear(x, nivel = 0) {
  const linea = enLinea(x);
  if (x === null || typeof x !== 'object' || linea.length + nivel * 2 <= 150) return linea;
  const pad = '  '.repeat(nivel + 1);
  const fin = '  '.repeat(nivel);
  if (Array.isArray(x)) return `[\n${x.map((y) => pad + formatear(y, nivel + 1)).join(',\n')}\n${fin}]`;
  return `{\n${Object.entries(x).map(([k, y]) => `${pad}${JSON.stringify(k)}: ${formatear(y, nivel + 1)}`).join(',\n')}\n${fin}}`;
}
