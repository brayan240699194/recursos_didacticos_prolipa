import test from 'node:test';
import assert from 'node:assert/strict';
import {
  LLAVES_MAX, NIVELES_VOZ, alcanzablesSinPuerta, PERSONAJES, ORDENES_MAX, colocarLlaves, destinoDePista, recorridoOptimo, aplicarOrden, armarPartida, configVoz, direccionInicial, ordenesDe, personajeDe, preguntasNecesarias, problemasVozLaberinto, puntosLaberinto, respuestaDeVoz, siguienteOrden, vecino,
} from '../src/dominio/juegos/vozLaberintoLogica.js';
import { camino, generarLaberinto } from '../src/dominio/juegos/robotLaberintoLogica.js';

// Un generador repetible (mulberry32) para que los laberintos de la prueba no cambien.
const semilla = (a) => () => {
  a |= 0; a = (a + 0x6d2b79f5) | 0;
  let t = Math.imul(a ^ (a >>> 15), 1 | a);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
};

test('ordenesDe entiende solo las palabras que se muestran, con tildes y mayúsculas', () => {
  assert.deepEqual(ordenesDe('Arriba'), ['arriba']);
  assert.deepEqual(ordenesDe('izquierda, luego abajo y después DERECHA'), ['izquierda', 'abajo', 'derecha']);
  assert.deepEqual(ordenesDe('¡Arriba!'), ['arriba']);
  assert.deepEqual(ordenesDe('ve a la izquierda'), ['izquierda']);
});

test('ordenesDe no acepta sinónimos ni las palabras antiguas: solo las de los botones', () => {
  assert.deepEqual(ordenesDe('avanza adelante sigue camina'), []);
  assert.deepEqual(ordenesDe('recto atrás regresa'), []);
  assert.deepEqual(ordenesDe('derechos izquierdas'), []);
});

test('ordenesDe ignora lo que no es una orden y limita el ruido', () => {
  assert.deepEqual(ordenesDe(''), []);
  assert.deepEqual(ordenesDe('hola profe qué bonito día'), []);
  assert.equal(ordenesDe('arriba '.repeat(40)).length, ORDENES_MAX);
});

test('el personaje mira siempre hacia una casilla abierta al empezar', () => {
  for (let k = 1; k <= 20; k++) {
    const lab = generarLaberinto(6, 5, semilla(k));
    assert.ok(vecino(lab, lab.inicio, direccionInicial(lab)) >= 0, `laberinto ${k}`);
  }
});

test('aplicarOrden: las direcciones son las de la pantalla, no las del personaje', () => {
  const lab = generarLaberinto(5, 4, semilla(7));
  // Desde cualquier casilla, cada orden mueve hacia ese lado de la pantalla (o choca), mire a donde mire el personaje.
  const lados = { arriba: [0, -1], derecha: [1, 0], abajo: [0, 1], izquierda: [-1, 0] };
  for (let i = 0; i < lab.cols * lab.filas; i++) {
    for (const dir of [0, 1, 2, 3]) {
      for (const [orden, [dx, dy]] of Object.entries(lados)) {
        const r = aplicarOrden(lab, { i, dir }, orden);
        if (r.resultado === 'pared') {
          assert.equal(r.estado.i, i);
        } else {
          assert.equal(r.estado.i % lab.cols - (i % lab.cols), dx);
          assert.equal(Math.floor(r.estado.i / lab.cols) - Math.floor(i / lab.cols), dy);
        }
      }
    }
  }
});

test('chocar con una pared no mueve al personaje y una orden desconocida no hace nada', () => {
  const lab = generarLaberinto(5, 4, semilla(3));
  const inicio = { i: lab.inicio, dir: 0 }; // esquina de arriba a la izquierda: arriba e izquierda son pared
  assert.equal(aplicarOrden(lab, inicio, 'arriba').resultado, 'pared');
  assert.equal(aplicarOrden(lab, inicio, 'izquierda').resultado, 'pared');
  assert.equal(aplicarOrden(lab, inicio, 'izquierda').estado.i, lab.inicio);
  assert.equal(aplicarOrden(lab, inicio, 'bailar').resultado, 'nada');
});

test('llegar a la casilla de la meta devuelve «meta»', () => {
  const lab = generarLaberinto(5, 4, semilla(11));
  const ruta = camino(lab, lab.inicio, lab.meta);
  const penultima = { i: ruta[ruta.length - 2], dir: 0 };
  assert.equal(aplicarOrden(lab, penultima, siguienteOrden(lab, penultima)).resultado, 'meta');
});

test('siguiendo la pista siempre se llega a la meta en el mínimo de órdenes', () => {
  for (let k = 1; k <= 30; k++) {
    const lab = generarLaberinto(8, 6, semilla(k));
    let estado = { i: lab.inicio, dir: direccionInicial(lab) };
    const optimo = camino(lab, lab.inicio, lab.meta).length - 1;
    let ordenes = 0;
    let resultado = '';
    while (resultado !== 'meta' && ordenes < 200) {
      const orden = siguienteOrden(lab, estado);
      assert.ok(orden, 'debe haber pista mientras no se llegue');
      ({ estado, resultado } = aplicarOrden(lab, estado, orden));
      assert.notEqual(resultado, 'pared', 'la pista nunca choca');
      ordenes += 1;
    }
    assert.equal(resultado, 'meta');
    assert.equal(ordenes, optimo);
    assert.equal(siguienteOrden(lab, estado), null);
  }
});

test('configVoz y armarPartida: valores seguros y laberintos del tamaño pedido', () => {
  assert.deepEqual(configVoz({}), { nivel: 'facil', personaje: 'raton', personajeImagen: '', laberintos: 2, llaves: 2, respuestas: 'numeros' });
  assert.deepEqual(configVoz({ nivel: 'raro', laberintos: 99, personaje: 'dragon', llaves: 99, respuestas: 'raro', personajeImagen: 'http://x' }), { nivel: 'facil', personaje: 'raton', personajeImagen: '', laberintos: 5, llaves: 5, respuestas: 'numeros' });
  assert.deepEqual(configVoz({ nivel: 'dificil', laberintos: '1', personaje: 'gato', llaves: 0, respuestas: 'letras' }), { nivel: 'dificil', personaje: 'gato', personajeImagen: '', laberintos: 1, llaves: 0, respuestas: 'letras' });
  const p = armarPartida({ nivel: 'medio', laberintos: 3, llaves: 0 }, semilla(5));
  assert.equal(p.length, 3);
  for (const { lab, optimo, dir } of p) {
    assert.equal(lab.cols, 7);
    assert.equal(lab.filas, 5);
    assert.ok(optimo >= 1);
    assert.ok(vecino(lab, lab.inicio, dir) >= 0);
  }
});

test('armarPartida en vertical hace laberintos más altos que anchos', () => {
  const [v] = armarPartida({ nivel: 'medio', laberintos: 1 }, semilla(9), true);
  assert.equal(v.lab.cols, 5);
  assert.equal(v.lab.filas, 7);
  assert.ok(vecino(v.lab, v.lab.inicio, v.dir) >= 0);
});

test('cada personaje tiene su nombre y su emoji', () => {
  for (const p of Object.values(PERSONAJES)) assert.ok(p.nombre && p.emoji);
});

test('la dificultad sube el tamaño del laberinto y el camino a recorrer', () => {
  const orden = ['facil', 'medio', 'dificil', 'experto'];
  const casillas = orden.map((n) => NIVELES_VOZ[n].cols * NIVELES_VOZ[n].filas);
  assert.deepEqual([...casillas].sort((a, b) => a - b), casillas);
  const optimo = (n) => {
    const partidas = Array.from({ length: 15 }, (_, k) => armarPartida({ nivel: n, laberintos: 1 }, semilla(k + 1))[0].optimo);
    return partidas.reduce((a, b) => a + b, 0) / partidas.length;
  };
  assert.ok(optimo('experto') > optimo('dificil') && optimo('dificil') > optimo('medio') && optimo('medio') > optimo('facil'));
});

test('puntosLaberinto premia ir directo y resta choques, con un mínimo', () => {
  assert.equal(puntosLaberinto({ ordenes: 8, optimo: 8, choques: 0 }), 200);
  assert.equal(puntosLaberinto({ ordenes: 16, optimo: 8, choques: 0 }), 150);
  assert.equal(puntosLaberinto({ ordenes: 8, optimo: 8, choques: 3 }), 170);
  assert.equal(puntosLaberinto({ ordenes: 100, optimo: 8, choques: 9 }), 50);
});

test('problemasVozLaberinto avisa de datos mal puestos y acepta los vacíos', () => {
  assert.deepEqual(problemasVozLaberinto({ tipo: 'voz-laberinto', llaves: 0 }), []);
  assert.deepEqual(problemasVozLaberinto({ nivel: 'medio', laberintos: 2, llaves: 0 }), []);
  assert.equal(problemasVozLaberinto({ nivel: 'gigante', llaves: 0 }).length, 1);
  assert.deepEqual(problemasVozLaberinto({ nivel: 'experto', llaves: 0 }), []);
  assert.equal(problemasVozLaberinto({ laberintos: 6, llaves: 0 }).length, 1);
  assert.deepEqual(problemasVozLaberinto({ laberintos: 5, llaves: 0 }), []);
  assert.equal(problemasVozLaberinto({ personaje: 'dragon', llaves: 0 }).length, 1);
  assert.deepEqual(problemasVozLaberinto({ personaje: 'perro', llaves: 0 }), []);
});

const pregunta = (n) => ({ pregunta: `Pregunta ${n}`, opciones: ['uno', 'dos', 'tres'], correcta: 1 });

test('colocarLlaves: cantidad pedida, distintas, nunca en la salida ni en la puerta, y fuera del camino directo si se puede', () => {
  for (let k = 1; k <= 20; k++) {
    const lab = generarLaberinto(9, 7, semilla(k));
    const llaves = colocarLlaves(lab, 4, semilla(k + 100));
    assert.equal(llaves.length, 4);
    assert.equal(new Set(llaves).size, 4);
    assert.ok(!llaves.includes(lab.inicio) && !llaves.includes(lab.meta));
    const ruta = new Set(camino(lab, lab.inicio, lab.meta));
    assert.ok(llaves.some((c) => !ruta.has(c)), 'al menos una llave obliga a explorar');
  }
  const chico = generarLaberinto(2, 2, semilla(1));
  const caben = [...alcanzablesSinPuerta(chico)].filter((c) => c !== chico.inicio).length;
  assert.equal(colocarLlaves(chico, 9, semilla(2)).length, caben); // solo caben las casillas libres y alcanzables
  assert.deepEqual(colocarLlaves(chico, 0), []);
});

test('las llaves siempre se pueden alcanzar sin cruzar la puerta cerrada', () => {
  for (let k = 1; k <= 60; k++) {
    const lab = generarLaberinto(7, 5, semilla(k));
    const alcanzables = alcanzablesSinPuerta(lab);
    assert.ok(!alcanzables.has(lab.meta));
    for (const c of colocarLlaves(lab, 5, semilla(k + 7))) assert.ok(alcanzables.has(c), `laberinto ${k}: llave ${c} detrás de la puerta`);
  }
});

test('la puerta cerrada no deja entrar y la abierta sí', () => {
  const lab = generarLaberinto(5, 4, semilla(11));
  const ruta = camino(lab, lab.inicio, lab.meta);
  const estado = { i: ruta[ruta.length - 2], dir: 0 };
  const orden = siguienteOrden(lab, estado);
  const cerrada = aplicarOrden(lab, estado, orden, false);
  assert.equal(cerrada.resultado, 'cerrada');
  assert.equal(cerrada.estado.i, estado.i);
  assert.equal(aplicarOrden(lab, estado, orden, true).resultado, 'meta');
  assert.equal(aplicarOrden(lab, estado, orden).resultado, 'meta'); // sin llaves la puerta ya está abierta
});

test('recorridoOptimo: sin llaves es el camino a la puerta y con llaves nunca es menor', () => {
  for (let k = 1; k <= 15; k++) {
    const lab = generarLaberinto(7, 5, semilla(k));
    const directo = camino(lab, lab.inicio, lab.meta).length - 1;
    assert.equal(recorridoOptimo(lab, []), directo);
    const llaves = colocarLlaves(lab, 3, semilla(k));
    assert.ok(recorridoOptimo(lab, llaves) >= directo);
  }
});

test('la pista va a la llave más cercana y, con todas recogidas, a la puerta', () => {
  const lab = generarLaberinto(9, 7, semilla(4));
  const llaves = colocarLlaves(lab, 3, semilla(5));
  const estado = { i: lab.inicio, dir: 0 };
  const cerca = destinoDePista(lab, estado, llaves);
  assert.ok(llaves.includes(cerca));
  const largo = (c) => camino(lab, estado.i, c).length;
  assert.ok(llaves.every((c) => largo(cerca) <= largo(c)));
  assert.equal(destinoDePista(lab, estado, []), lab.meta);
});

test('se puede jugar un laberinto entero con la pista: llaves primero y puerta al final', () => {
  for (let k = 1; k <= 12; k++) {
    const [{ lab, llaves, dir, optimo }] = armarPartida({ nivel: 'medio', laberintos: 1, llaves: 3, preguntas: [pregunta(1), pregunta(2), pregunta(3)] }, semilla(k));
    let estado = { i: lab.inicio, dir };
    const pendientes = new Set(llaves);
    let ordenes = 0;
    let resultado = '';
    while (resultado !== 'meta' && ordenes < 400) {
      const orden = siguienteOrden(lab, estado, destinoDePista(lab, estado, [...pendientes]));
      ({ estado, resultado } = aplicarOrden(lab, estado, orden, pendientes.size === 0));
      assert.notEqual(resultado, 'pared');
      assert.notEqual(resultado, 'cerrada', 'con la pista nunca se choca con la puerta cerrada');
      pendientes.delete(estado.i);
      ordenes += 1;
    }
    assert.equal(resultado, 'meta');
    assert.equal(pendientes.size, 0);
    assert.ok(ordenes >= optimo);
  }
});

test('armarPartida: una pregunta distinta por llave en toda la partida', () => {
  const propias = [1, 2, 3, 4].map(pregunta);
  const p = armarPartida({ llaves: 2, laberintos: 2, preguntas: propias }, semilla(3));
  assert.deepEqual(p.map((l) => l.llaves.length), [2, 2]);
  const textos = p.flatMap((l) => l.preguntas.map((q) => q.pregunta));
  assert.equal(new Set(textos).size, 4, 'sin repetir mientras alcancen');
  for (const q of p.flatMap((l) => l.preguntas)) assert.equal(q.opciones[q.correcta], 'dos');
  const [c] = armarPartida({ llaves: 0, laberintos: 1 }, semilla(3));
  assert.deepEqual([c.llaves, c.preguntas], [[], []]);
  assert.equal(c.optimo, camino(c.lab, c.lab.inicio, c.lab.meta).length - 1);
});

test('armarPartida: si faltan preguntas se repiten, y sin ninguna no hay llaves', () => {
  const [a, b] = armarPartida({ llaves: 2, laberintos: 2, preguntas: [pregunta(1)] }, semilla(3));
  assert.equal(a.llaves.length + b.llaves.length, 4);
  const [sin] = armarPartida({ llaves: 2, laberintos: 1 }, semilla(3));
  assert.deepEqual(sin.llaves, []);
});

test('problemasVozLaberinto: avisa cuántas preguntas faltan (laberintos × llaves)', () => {
  assert.equal(preguntasNecesarias({ laberintos: 3, llaves: 2 }), 6);
  assert.deepEqual(problemasVozLaberinto({ laberintos: 2, llaves: 2, preguntas: [1, 2, 3, 4].map(pregunta) }), []);
  const faltan = problemasVozLaberinto({ laberintos: 2, llaves: 2, preguntas: [1, 2, 3].map(pregunta) });
  assert.equal(faltan.length, 1);
  assert.match(faltan[0], /Faltan 1 pregunta/);
  assert.match(problemasVozLaberinto({ laberintos: 2, llaves: 2 })[0], /Faltan 4 preguntas/);
  assert.deepEqual(problemasVozLaberinto({ llaves: 0 }), []);
  assert.equal(problemasVozLaberinto({ llaves: LLAVES_MAX + 1, preguntas: [pregunta(1)] }).length >= 1, true);
  assert.equal(problemasVozLaberinto({ llaves: 1, laberintos: 1, preguntas: [{ pregunta: 'Mal', opciones: ['a', 'a'], correcta: 0 }] }).length >= 1, true);
  assert.equal(problemasVozLaberinto({ llaves: 0, personajeImagen: 'http://x/y.png' }).length, 1);
});

test('respuestaDeVoz entiende las respuestas según el estilo del docente', () => {
  assert.equal(respuestaDeVoz('uno', 'numeros'), 0);
  assert.equal(respuestaDeVoz('la 3', 'numeros'), 2);
  assert.equal(respuestaDeVoz('cuatro', 'numeros', 3), -1);
  assert.equal(respuestaDeVoz('a', 'numeros'), -1);
  assert.equal(respuestaDeVoz('b', 'letras'), 1);
  assert.equal(respuestaDeVoz('letra ce', 'letras'), 2);
  assert.equal(respuestaDeVoz('hola me llamo juan', 'letras'), -1);
  assert.equal(respuestaDeVoz('Opción 2', 'opcion'), 1);
  assert.equal(respuestaDeVoz('opción tres', 'opcion'), 2);
  assert.equal(respuestaDeVoz('dos', 'opcion'), -1);
  assert.equal(respuestaDeVoz('', 'numeros'), -1);
});

test('personajeDe usa la imagen propia si es válida y el animal si no', () => {
  const img = 'data:image/png;base64,AAAA';
  assert.equal(personajeDe(configVoz({ personajeImagen: img })).imagen, img);
  assert.equal(personajeDe(configVoz({ personaje: 'gato' })).emoji, '🐱');
});
