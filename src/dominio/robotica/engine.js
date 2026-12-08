// ============================================================================
//  Motor del minijuego de lógica (estilo Lightbot) — JavaScript puro, sin React.
//  Se puede probar con Node (tests/engine.test.mjs) y reutilizar en otro motor
//  gráfico (Phaser, Canvas…) si en el futuro se desea.
// ============================================================================
//
//  FORMATO DEL NIVEL (viene de curriculo-data.json):
//  {
//    "mapa": ["..*", ".#.", "..."],   '.' = piso, '*' = baldosa con luz, '#' = vacío/obstáculo
//    "inicio": { "x": 0, "y": 0, "dir": "E" },   dir: N | E | S | O
//    "bloques": ["avanzar", "izquierda", "derecha", "luz", "repetir"],
//    "maxBloques": 8,     límite de bloques que se pueden usar (opcional)
//    "optimo": 5          cantidad de bloques de la mejor solución (para 3 estrellas)
//  }
//
//  FORMATO DEL PROGRAMA (árbol de bloques):
//  [ { id, op: 'avanzar' }, { id, op: 'repetir', veces: 3, cuerpo: [ ... ] } ]
// ============================================================================

export const DIRECCIONES = ['N', 'E', 'S', 'O'];
const DELTA = { N: [0, -1], E: [1, 0], S: [0, 1], O: [-1, 0] };
const ANGULO = { N: -90, E: 0, S: 90, O: 180 };

export const OPERACIONES = {
  avanzar: { etiqueta: 'Avanzar', icono: '⬆️', color: 'bg-sky-500' },
  izquierda: { etiqueta: 'Girar izq.', icono: '↩️', color: 'bg-amber-500' },
  derecha: { etiqueta: 'Girar der.', icono: '↪️', color: 'bg-amber-500' },
  luz: { etiqueta: 'Encender luz', icono: '💡', color: 'bg-yellow-400' },
  repetir: { etiqueta: 'Repetir', icono: '🔁', color: 'bg-violet-500' },
};

const clave = (x, y) => `${x},${y}`;

/** Convierte la definición del JSON en una estructura cómoda para el motor. */
export function parsearNivel(nivel) {
  const filas = nivel.mapa.map((f) => [...f]);
  const alto = filas.length;
  const ancho = Math.max(...filas.map((f) => f.length));
  const luces = [];
  const celdas = Array.from({ length: alto }, (_, y) =>
    Array.from({ length: ancho }, (_, x) => {
      const c = filas[y][x] ?? '#';
      if (c === '*') luces.push({ x, y });
      return c === '#' ? 'vacio' : c === '*' ? 'luz' : 'piso';
    }),
  );
  const dir = (nivel.inicio?.dir || 'E').toUpperCase().replace('W', 'O');
  return {
    ancho,
    alto,
    celdas,
    luces,
    inicio: { x: nivel.inicio?.x ?? 0, y: nivel.inicio?.y ?? 0, dir },
    maxBloques: nivel.maxBloques ?? Infinity,
    optimo: nivel.optimo ?? null,
  };
}

export function estadoInicial(nivelP) {
  const { x, y, dir } = nivelP.inicio;
  return { x, y, dir, angulo: ANGULO[dir], encendidas: [] };
}

export function esTransitable(nivelP, x, y) {
  return x >= 0 && y >= 0 && x < nivelP.ancho && y < nivelP.alto && nivelP.celdas[y][x] !== 'vacio';
}

/** Aplica UNA operación atómica. Devuelve { estado, evento }. Nunca muta el estado recibido. */
export function aplicar(nivelP, estado, op) {
  switch (op) {
    case 'avanzar': {
      const [dx, dy] = DELTA[estado.dir];
      const nx = estado.x + dx;
      const ny = estado.y + dy;
      if (!esTransitable(nivelP, nx, ny)) return { estado, evento: 'choque' };
      return { estado: { ...estado, x: nx, y: ny }, evento: 'movio' };
    }
    case 'izquierda':
    case 'derecha': {
      const paso = op === 'izquierda' ? -1 : 1;
      const i = DIRECCIONES.indexOf(estado.dir);
      const dir = DIRECCIONES[(i + paso + 4) % 4];
      return { estado: { ...estado, dir, angulo: estado.angulo + paso * 90 }, evento: 'giro' };
    }
    case 'luz': {
      if (nivelP.celdas[estado.y][estado.x] !== 'luz') return { estado, evento: 'sin-luz' };
      const k = clave(estado.x, estado.y);
      const encendidas = estado.encendidas.includes(k)
        ? estado.encendidas.filter((e) => e !== k) // como en Lightbot: la luz se alterna
        : [...estado.encendidas, k];
      return { estado: { ...estado, encendidas }, evento: encendidas.includes(k) ? 'luz-on' : 'luz-off' };
    }
    default:
      return { estado, evento: 'desconocido' };
  }
}

/** Expande el árbol (bucles incluidos) a una lista lineal de pasos { op, id }. */
export function aplanar(programa, limite = 1000) {
  const pasos = [];
  const visitar = (bloques) => {
    for (const b of bloques) {
      if (pasos.length >= limite) return;
      if (b.op === 'repetir') {
        for (let k = 0; k < (b.veces ?? 2); k++) {
          pasos.push({ op: 'repetir-vuelta', id: b.id, vuelta: k + 1 });
          visitar(b.cuerpo || []);
        }
      } else pasos.push({ op: b.op, id: b.id });
    }
  };
  visitar(programa);
  return pasos.slice(0, limite);
}

export const gano = (nivelP, estado) => estado.encendidas.length === nivelP.luces.length && nivelP.luces.length > 0;

/**
 * Ejecuta el programa completo y devuelve la traza paso a paso
 * (la interfaz la reproduce con animación; el motor no sabe nada de tiempos).
 */
export function ejecutar(nivelP, programa) {
  let estado = estadoInicial(nivelP);
  const traza = [];
  for (const paso of aplanar(programa)) {
    if (paso.op === 'repetir-vuelta') {
      traza.push({ ...paso, estado, evento: 'vuelta' });
      continue;
    }
    const r = aplicar(nivelP, estado, paso.op);
    estado = r.estado;
    traza.push({ ...paso, estado, evento: r.evento });
    if (gano(nivelP, estado)) break;
  }
  return { traza, final: estado, victoria: gano(nivelP, estado) };
}

/** Cuenta bloques como los ve el niño: "repetir" cuenta 1 + los bloques de su interior. */
export function contarBloques(programa) {
  return programa.reduce((n, b) => n + 1 + (b.op === 'repetir' ? contarBloques(b.cuerpo || []) : 0), 0);
}

export function calcularEstrellas(nivelP, programa, victoria) {
  if (!victoria) return 0;
  if (!nivelP.optimo) return 3;
  const usados = contarBloques(programa);
  if (usados <= nivelP.optimo) return 3;
  if (usados <= nivelP.optimo + 2) return 2;
  return 1;
}

let contador = 0;
export const nuevoId = () => `b${Date.now().toString(36)}${(contador++).toString(36)}`;

/** Convierte la notación compacta del JSON ("solucionEjemplo") a árbol de bloques. */
export function desdeCompacto(lista) {
  return lista.map((item) =>
    typeof item === 'string'
      ? { id: nuevoId(), op: item }
      : { id: nuevoId(), op: 'repetir', veces: item.repetir, cuerpo: desdeCompacto(item.cuerpo) },
  );
}
