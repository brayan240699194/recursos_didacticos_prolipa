// ============================================================================
//  Generador de juegos → public/curriculo-data.json
//  1) Alinea las asignaturas con la malla del MinEduc (EGB y tronco común del BGU).
//  2) Para cada asignatura de cada grado completa hasta JUEGOS_POR_MATERIA juegos:
//     · Matemática, Robótica, Lengua de señas y Pensamiento: generados por código
//       (respuestas calculadas, niveles de robot verificados con el motor).
//     · Resto: a partir de los bancos de contenido en contenido/bancos/<grado>.json.
//  Es idempotente: borra y vuelve a crear la unidad "Zona de juegos" de cada grado.
//  Uso: node scripts/generar-juegos.mjs   (luego: npm run validate:data)
// ============================================================================
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { aplanar, desdeCompacto, ejecutar, parsearNivel, contarBloques } from '../src/features/robotics/engine.js';
import { aleatorioConSemilla, generarEjercicio } from '../src/features/games/calculo.js';

const RUTA = 'public/curriculo-data.json';
const JUEGOS_POR_MATERIA = 5;
const data = JSON.parse(readFileSync(RUTA, 'utf8'));
const avisos = [];

// ---------------------------------------------------------------------------
// 1) Alineación curricular
// ---------------------------------------------------------------------------
const MATERIAS_NUEVAS = [
  { id: 'fisica', nombre: 'Física', icono: '⚛️', color: '#0284c7', area: 'stem', descripcion: 'Movimiento, fuerzas, energía, ondas y electricidad (Bachillerato).' },
  { id: 'quimica', nombre: 'Química', icono: '🧪', color: '#059669', area: 'stem', descripcion: 'Materia, átomos, reacciones y química orgánica (Bachillerato).' },
  { id: 'biologia', nombre: 'Biología', icono: '🧬', color: '#16a34a', area: 'stem', descripcion: 'Célula, genética, evolución y ecología (Bachillerato).' },
  { id: 'historia', nombre: 'Historia', icono: '📜', color: '#9333ea', area: 'sociedad', descripcion: 'De las civilizaciones antiguas al mundo contemporáneo (Bachillerato).' },
  { id: 'civica', nombre: 'Educación para la Ciudadanía', icono: '⚖️', color: '#0f766e', area: 'sociedad', descripcion: 'Constitución, Estado, democracia y derechos humanos (Bachillerato).' },
  { id: 'filosofia', nombre: 'Filosofía', icono: '💭', color: '#6d28d9', area: 'sociedad', descripcion: 'Pensamiento crítico, lógica, ética y grandes filósofos (1.º y 2.º BGU).' },
  { id: 'emprendimiento', nombre: 'Emprendimiento y Gestión', icono: '💼', color: '#b45309', area: 'vida', descripcion: 'Ideas de negocio, costos, marketing y plan de negocios (2.º y 3.º BGU).' },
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
  1: { modo: 'suma', rango: [1, 5], seg: 90, meta: 8, atrapar: ['mayores que 5', (n) => n > 5, [1, 10]], ordenar: 'enteros-pequenos' },
  2: { modo: 'suma', rango: [1, 10], seg: 75, meta: 10, atrapar: ['números pares', (n) => n % 2 === 0, [1, 20]], ordenar: 'enteros-pequenos' },
  3: { modo: 'resta', rango: [5, 50], seg: 60, meta: 10, atrapar: ['números impares', (n) => n % 2 === 1, [1, 30]], ordenar: 'centenas' },
  4: { modo: 'multiplicacion', rango: [2, 10], seg: 60, meta: 12, atrapar: ['múltiplos de 3', (n) => n % 3 === 0, [1, 40]], ordenar: 'miles' },
  5: { modo: 'division', rango: [2, 10], seg: 60, meta: 10, atrapar: ['múltiplos de 4', (n) => n % 4 === 0, [1, 50]], ordenar: 'decimales' },
  6: { modo: 'mixto', rango: [2, 12], seg: 60, meta: 12, atrapar: ['números primos', esPrimo, [2, 40]], ordenar: 'decimales' },
  7: { modo: 'enteros', rango: [1, 15], seg: 60, meta: 10, atrapar: ['números negativos', (n) => n < 0, [-20, 20]], ordenar: 'negativos' },
  8: { modo: 'enteros', rango: [1, 25], seg: 60, meta: 12, atrapar: ['cuadrados perfectos', (n) => Number.isInteger(Math.sqrt(n)), [1, 100]], ordenar: 'negativos' },
  9: { modo: 'potencias', rango: [2, 12], seg: 60, meta: 10, atrapar: ['números primos', esPrimo, [2, 60]], ordenar: 'fracciones' },
  10: { modo: 'ecuaciones', rango: [1, 9], seg: 90, meta: 8, atrapar: ['múltiplos de 7', (n) => n % 7 === 0, [1, 80]], ordenar: 'fracciones' },
  11: { modo: 'porcentajes', rango: [4, 60], seg: 60, meta: 10, atrapar: ['cuadrados perfectos', (n) => Number.isInteger(Math.sqrt(n)), [1, 150]], ordenar: 'potencias' },
  12: { modo: 'raices', rango: [2, 20], seg: 60, meta: 10, atrapar: ['números primos', esPrimo, [2, 100]], ordenar: 'potencias' },
  13: { modo: 'ecuaciones', rango: [1, 12], seg: 90, meta: 10, atrapar: ['múltiplos de 9', (n) => n % 9 === 0, [1, 120]], ordenar: 'fracciones' },
};
function esPrimo(n) {
  if (n < 2) return false;
  for (let i = 2; i * i <= n; i++) if (n % i === 0) return false;
  return true;
}
const MODO_TEXTO = { suma: 'sumas', resta: 'restas', multiplicacion: 'multiplicaciones', division: 'divisiones', mixto: 'operaciones', enteros: 'operaciones con enteros', potencias: 'potencias', raices: 'raíces', ecuaciones: 'ecuaciones', porcentajes: 'porcentajes' };

function juegosMatematica(n, r) {
  const c = MAT[n];
  const ej = (k) => generarEjercicio(c.modo, { min: c.rango[0], max: c.rango[1] }, r);
  const lista = [];
  // Cálculo relámpago
  lista.push({ tipo: 'calculo-rapido', titulo: `Relámpago de ${MODO_TEXTO[c.modo]}`, modo: c.modo, rango: c.rango, meta: c.meta, segundos: c.seg });
  // Preguntas (globos o carrera según la edad)
  const preguntas = Array.from({ length: 5 }, () => {
    const e = ej();
    const texto = c.modo === 'ecuaciones' ? `Si ${e.texto.split('  →')[0]}, ¿cuánto vale x?` : `¿Cuánto es ${e.texto}?`;
    return pregunta(texto, e.respuesta, distractoresNum(e.respuesta, r, { min: n <= 6 ? 0 : -999 }), r);
  });
  lista.push(n <= 7 ? { tipo: 'globos', titulo: 'Explota la respuesta', preguntas } : { tipo: 'carrera', titulo: 'Carrera matemática', rival: 9, preguntas });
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
  // Lluvia de números
  const [nombre, cumple, [a, b]] = c.atrapar;
  const todos = barajar(Array.from({ length: b - a + 1 }, (_, k) => a + k), r);
  const fmt = (x) => (x < 0 ? `−${-x}` : String(x));
  lista.push({ tipo: 'atrapar', titulo: `Atrapa los ${nombre}`, objetivo: `Atrapa solo los ${nombre}`, correctos: todos.filter(cumple).slice(0, 10).map(fmt), incorrectos: todos.filter((x) => !cumple(x)).slice(0, 8).map(fmt), meta: 6 });
  // Ordenar
  lista.push(ordenarNumeros(c.ordenar, r));
  return lista;
}
function ordenarNumeros(tipo, r) {
  let items;
  if (tipo === 'enteros-pequenos') items = barajar([...Array(20)].map((_, k) => k + 1), r).slice(0, 5).sort((x, y) => x - y).map((x) => ({ texto: String(x) }));
  if (tipo === 'centenas') items = barajar([...Array(99)].map((_, k) => (k + 1) * 7), r).slice(0, 5).sort((x, y) => x - y).map((x) => ({ texto: String(x) }));
  if (tipo === 'miles') items = barajar([...Array(60)].map((_, k) => 1000 + k * 137), r).slice(0, 5).sort((x, y) => x - y).map((x) => ({ texto: x.toLocaleString('es-EC') }));
  if (tipo === 'decimales') items = barajar([0.25, 0.5, 0.75, 1.2, 1.05, 2.3, 0.9, 1.5], r).slice(0, 5).sort((x, y) => x - y).map((x) => ({ texto: String(x).replace('.', ',') }));
  if (tipo === 'negativos') items = barajar([-15, -9, -4, -1, 0, 3, 7, 12], r).slice(0, 6).sort((x, y) => x - y).map((x) => ({ texto: x < 0 ? `−${-x}` : String(x) }));
  if (tipo === 'fracciones')
    items = barajar([['1/8', 0.125], ['1/4', 0.25], ['1/3', 0.333], ['1/2', 0.5], ['2/3', 0.667], ['3/4', 0.75], ['5/4', 1.25]], r)
      .slice(0, 5)
      .sort((x, y) => x[1] - y[1])
      .map(([t, v]) => ({ texto: t, dato: String(Math.round(v * 1000) / 1000).replace('.', ',') }));
  if (tipo === 'potencias')
    items = barajar([['2³', 8], ['3²', 9], ['2⁴', 16], ['5²', 25], ['3³', 27], ['2⁵', 32], ['7²', 49], ['4³', 64]], r)
      .slice(0, 5)
      .sort((x, y) => x[1] - y[1])
      .map(([t, v]) => ({ texto: t, dato: String(v) }));
  return { tipo: 'ordenar', titulo: 'De menor a mayor', instruccion: 'Ordena del menor al mayor.', inicio: 'Menor', fin: 'Mayor', items };
}

// ---------------------------------------------------------------------------
// 2b) Robótica: niveles generados y verificados con el motor
// ---------------------------------------------------------------------------
const D = { N: [0, -1], E: [1, 0], S: [0, 1], O: [-1, 0] };
const GIRO = { izquierda: { N: 'O', O: 'S', S: 'E', E: 'N' }, derecha: { N: 'E', E: 'S', S: 'O', O: 'N' } };
function simular(compacto) {
  let x = 0;
  let y = 0;
  let dir = 'E';
  const camino = new Set(['0,0']);
  const luces = [];
  for (const p of aplanar(desdeCompacto(compacto))) {
    if (p.op === 'avanzar') {
      x += D[dir][0];
      y += D[dir][1];
      camino.add(`${x},${y}`);
    } else if (p.op === 'izquierda' || p.op === 'derecha') dir = GIRO[p.op][dir];
    else if (p.op === 'luz') {
      if (luces.includes(`${x},${y}`)) return null; // encender dos veces la apagaría
      luces.push(`${x},${y}`);
    }
  }
  return luces.length ? { camino, luces } : null;
}
const rep = (n, cuerpo) => ({ repetir: n, cuerpo });
const av = (n) => Array(n).fill('avanzar');
const giro = (r) => (r() < 0.5 ? 'izquierda' : 'derecha');
const MOTIVOS = {
  1: (r) => [...av(entre(2, 4, r)), 'luz'],
  2: (r) => [...av(entre(1, 3, r)), ...(r() < 0.5 ? ['luz'] : []), giro(r), ...av(entre(1, 3, r)), 'luz'],
  3: (r) => {
    const s = [];
    for (let k = 0; k < 3; k++) {
      s.push(...av(entre(1, 2, r)));
      if (r() < 0.6 || k === 2) s.push('luz');
      if (k < 2) s.push(giro(r));
    }
    return s;
  },
  4: (r) =>
    [
      () => [rep(entre(3, 4, r), ['avanzar', 'luz'])],
      () => [rep(3, ['avanzar', 'avanzar', 'luz'])],
      () => [rep(entre(3, 4, r), ['avanzar', 'izquierda', 'avanzar', 'luz', 'derecha'])],
      () => [rep(4, ['luz', 'avanzar', 'avanzar', 'derecha'])],
      () => [rep(3, ['avanzar', 'derecha', 'avanzar', 'luz', 'izquierda'])],
    ][entre(0, 4, r)](),
  5: (r) =>
    [
      () => [rep(4, [rep(2, ['luz', 'avanzar']), 'derecha'])],
      () => [rep(3, [rep(2, ['avanzar', 'luz']), 'izquierda', 'avanzar', 'derecha'])],
      () => [rep(2, [rep(3, ['avanzar', 'luz']), 'derecha', 'avanzar', 'derecha'])],
      () => [rep(4, [rep(entre(2, 3, r), ['avanzar']), 'luz', 'izquierda'])],
    ][entre(0, 3, r)](),
};
const BLOQUES_POR_DIF = { 1: ['avanzar', 'luz'], 2: ['avanzar', 'izquierda', 'derecha', 'luz'], 3: ['avanzar', 'izquierda', 'derecha', 'luz'], 4: ['avanzar', 'izquierda', 'derecha', 'luz', 'repetir'], 5: ['avanzar', 'izquierda', 'derecha', 'luz', 'repetir'] };

function nivelRobot(dif, r, n) {
  for (let intento = 0; intento < 200; intento++) {
    const compacto = MOTIVOS[dif](r);
    const sim = simular(compacto);
    if (!sim) continue;
    const pts = [...sim.camino].map((k) => k.split(',').map(Number));
    const minX = Math.min(...pts.map((p) => p[0]));
    const minY = Math.min(...pts.map((p) => p[1]));
    const ancho = Math.max(...pts.map((p) => p[0])) - minX + 1;
    const alto = Math.max(...pts.map((p) => p[1])) - minY + 1;
    if (ancho > 7 || alto > 7 || ancho * alto < 3) continue;
    const mapa = Array.from({ length: alto }, () => Array(ancho).fill('#'));
    pts.forEach(([x, y]) => (mapa[y - minY][x - minX] = '.'));
    // baldosas extra junto al camino (para que no sea solo seguir el pasillo)
    pts.forEach(([x, y]) => {
      for (const [dx, dy] of Object.values(D)) {
        const nx = x - minX + dx;
        const ny = y - minY + dy;
        if (mapa[ny]?.[nx] === '#' && r() < 0.18) mapa[ny][nx] = '.';
      }
    });
    sim.luces.forEach((k) => {
      const [x, y] = k.split(',').map(Number);
      mapa[y - minY][x - minX] = '*';
    });
    const nivel = { mapa: mapa.map((f) => f.join('')), inicio: { x: -minX, y: -minY, dir: 'E' } };
    const prog = desdeCompacto(compacto);
    if (!ejecutar(parsearNivel(nivel), prog).victoria) continue;
    const bloques = contarBloques(prog);
    return {
      tipo: 'robot',
      titulo: ['Primeros pasos', 'La esquina', 'Camino con curvas', 'Patrón repetido', 'Bucles dentro de bucles'][dif - 1],
      instruccion: `Programa al robot para encender ${sim.luces.length === 1 ? 'la luz' : `las ${sim.luces.length} luces`}.${dif >= 4 ? ' ¡Usa Repetir para ahorrar bloques!' : ''}`,
      pista: dif >= 4 ? 'Busca la parte del camino que se repite y ponla dentro de «Repetir».' : 'Cuenta las baldosas y fíjate hacia dónde mira el robot.',
      ...nivel,
      bloques: BLOQUES_POR_DIF[dif],
      maxBloques: dif >= 4 ? bloques + 4 : aplanar(prog).length + (n <= 2 ? 4 : 3),
      optimo: dif >= 4 ? bloques : aplanar(prog).length,
      solucionEjemplo: compacto,
    };
  }
  throw new Error(`No se pudo generar un nivel de dificultad ${dif}`);
}
const DIF_ROBOT = { 1: [1, 1, 2, 2], 2: [1, 2, 2, 3], 3: [2, 3, 3, 4], 4: [3, 3, 4, 4], 5: [3, 4, 4, 5], 6: [4, 4, 5, 5], 7: [4, 5, 5, 5], 8: [3, 4, 5, 5], 9: [4, 5, 5, 5], 10: [4, 5, 5, 5] };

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
    tipo: 'globos',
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
const FIGURAS = ['🔴', '🔵', '🟢', '🟡', '🟣', '⭐', '🔺', '🟦'];
function juegosPensamiento(n, r) {
  const retos = Array.from({ length: 4 }, (_, k) => {
    if (n >= 4 && k >= 2) {
      const inicio = entre(1, 9, r);
      const paso = entre(2, n + 2, r);
      const sec = Array.from({ length: 5 }, (_, i) => inicio + paso * i);
      const sig = inicio + paso * 5;
      const opciones = barajar([sig, sig + 1, sig - paso + 1].map(String), r);
      return { secuencia: sec.map(String), opciones, correcta: opciones.indexOf(String(sig)), explicacion: `Cada número suma ${paso}.` };
    }
    const unidad = barajar(FIGURAS, r).slice(0, k === 0 ? 2 : 3);
    const patron = k === 1 && n >= 2 ? [unidad[0], unidad[0], unidad[1]] : unidad;
    const sec = Array.from({ length: patron.length * 2 + 1 }, (_, i) => patron[i % patron.length]);
    const sig = patron[sec.length % patron.length];
    const opciones = barajar([...new Set([sig, ...barajar(FIGURAS.filter((f) => f !== sig), r).slice(0, 2)])], r);
    return { secuencia: sec, opciones, correcta: opciones.indexOf(sig) };
  });
  const ANIMALES = [['🐶', 'perro'], ['🐱', 'gato'], ['🐮', 'vaca'], ['🐸', 'rana'], ['🐢', 'tortuga'], ['🦜', 'loro'], ['🐴', 'caballo'], ['🐧', 'pingüino']];
  const ordenes = n <= 4
    ? { titulo: 'Del más pequeño al más grande', items: ['🐜 Hormiga', '🐭 Ratón', '🐱 Gato', '🐴 Caballo', '🐘 Elefante'], inicio: 'Más pequeño', fin: 'Más grande' }
    : { titulo: 'De menor a mayor duración', items: ['Un segundo', 'Un minuto', 'Una hora', 'Un día', 'Una semana', 'Un año'], inicio: 'Más corto', fin: 'Más largo' };
  return [
    { tipo: 'patron', titulo: '¿Qué sigue?', instruccion: 'Descubre el patrón y elige lo que sigue.', retos },
    { tipo: 'memoria', titulo: 'Memoria de animales', instruccion: 'Encuentra cada animal con su nombre.', pares: barajar(ANIMALES, r).slice(0, n <= 2 ? 4 : 6) },
    { tipo: 'ordenar', titulo: ordenes.titulo, instruccion: 'Arrastra las tarjetas al orden correcto.', inicio: ordenes.inicio, fin: ordenes.fin, items: ordenes.items.map((texto) => ({ texto })) },
    {
      tipo: 'atrapar',
      titulo: 'Cazador de figuras',
      objetivo: 'Atrapa las figuras que tienen 4 lados',
      correctos: ['cuadrado', 'rectángulo', 'rombo', 'trapecio', 'romboide'],
      incorrectos: ['triángulo', 'círculo', 'pentágono', 'hexágono', 'óvalo'],
      meta: 5,
    },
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
      { tipo: 'atrapar', titulo: `Lluvia: ${b.tema}`, objetivo: 'Atrapa las palabras bien escritas', correctos: ps.map((p) => p.correcta), incorrectos: ps.map((p) => p.incorrecta), meta: 6 },
      { tipo: 'construir-palabra', titulo: `Arma la palabra: ${b.tema}`, items: barajar(ps, r).slice(0, 5).map((p) => ({ palabra: p.correcta, pista: p.pista })) },
      { tipo: 'globos', titulo: '¿Cuál está bien escrita?', preguntas: barajar(ps, r).slice(0, 5).map((p) => pregunta(`¿Cuál está bien escrita? ${p.pista}`, p.correcta, [p.incorrecta], r)) },
      { tipo: 'sopa-letras', titulo: `Sopa de letras: ${b.tema}`, palabras: ps.slice(0, 6).map((p) => p.correcta), nivel: n <= 3 ? 'facil' : 'medio' },
      { tipo: 'memoria', titulo: 'Memoria de palabras', pares: ps.slice(0, 5).map((p) => [p.pista, p.correcta]) },
    ];
  }
  if (id === 'ingles') {
    const v = b.vocabulario;
    return [
      { tipo: 'atrapar', titulo: `Catch: ${b.tema}`, objetivo: b.categoria, correctos: v.map(([en]) => en), incorrectos: b.distractores, meta: 6 },
      { tipo: 'unir', titulo: `Match: ${b.tema}`, idioma: 'en-US', pares: v.slice(0, 5) },
      joven ? { tipo: 'carrera', titulo: `${b.tema} race`, idioma: 'en-US', preguntas: b.preguntas } : { tipo: 'globos', titulo: `${b.tema} quiz`, idioma: 'en-US', preguntas: b.preguntas },
      { tipo: 'construir-palabra', titulo: 'Spell it!', idioma: 'en-US', items: v.slice(3, 8).map(([en, es]) => ({ palabra: en.toLowerCase(), pista: es })) },
      { tipo: 'sopa-letras', titulo: `Word search: ${b.tema}`, idioma: 'en-US', palabras: v.slice(0, 6).map(([en]) => en), nivel: joven ? 'dificil' : 'medio' },
      { tipo: 'desliza', titulo: 'True or false?', afirmaciones: b.afirmaciones },
      { tipo: 'memoria', titulo: 'Memory', idioma: 'en-US', pares: v.slice(2, 7) },
    ];
  }
  const lista = [
    joven ? { tipo: 'carrera', titulo: `Carrera: ${b.tema}`, preguntas: b.preguntas } : { tipo: 'globos', titulo: `Globos: ${b.tema}`, preguntas: b.preguntas },
    { tipo: 'desliza', titulo: `¿Verdadero o falso? ${b.tema}`, afirmaciones: b.afirmaciones },
    { tipo: 'unir', titulo: `Conecta: ${b.tema}`, pares: b.pares },
    { tipo: 'sopa-letras', titulo: `Sopa de letras: ${b.tema}`, palabras: b.palabras, nivel: n <= 3 ? 'facil' : n <= 7 ? 'medio' : 'dificil' },
  ];
  if (b.secuencia) lista.push({ tipo: 'ordenar', ...b.secuencia, items: b.secuencia.items });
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
    else if (materia === 'robotica') [candidatos, tema] = [(DIF_ROBOT[n] || [4, 5, 5]).map((d) => nivelRobot(d, r, n)), 'Retos de programación'];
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
    const nuevos = [...candidatos.filter((a) => !tiposYa.has(a.tipo) || a.tipo === 'robot'), ...candidatos.filter((a) => tiposYa.has(a.tipo) && a.tipo !== 'robot')].slice(0, faltan);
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
