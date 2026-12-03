// Valida public/curriculo-data.json antes de publicar.
// Uso: npm run validate:data   (o: node scripts/validate-curriculo.mjs ruta/al/archivo.json)
// Pensado para el equipo editorial: mensajes claros indicando DÓNDE está el error.
import { readFileSync } from 'node:fs';
import { parsearNivel, ejecutar, desdeCompacto, contarBloques } from '../src/features/robotics/engine.js';
import { quitarTildes } from '../src/features/spelling/ortografia.js';
import { generarSopa } from '../src/features/games/sopa.js';
import { MODOS as MODOS_CALCULO } from '../src/features/games/calculo.js';

const ruta = process.argv[2] || 'public/curriculo-data.json';
const errores = [];
const avisos = [];
const err = (donde, msg) => errores.push(`✖ ${donde}: ${msg}`);
const aviso = (donde, msg) => avisos.push(`⚠ ${donde}: ${msg}`);

let data;
try {
  data = JSON.parse(readFileSync(ruta, 'utf8'));
} catch (e) {
  console.error(`✖ El archivo ${ruta} no es un JSON válido:\n  ${e.message}\n  Revisa comas, comillas y llaves.`);
  process.exit(1);
}

const MODULOS = (data.materias || []).map((m) => m.id);
const SIMULADORES = ['circuito', 'ciclo-agua', 'fracciones', 'monedas'];
const DEDOS = ['pulgar', 'indice', 'medio', 'anular', 'menique'];
const BLOQUES = ['avanzar', 'izquierda', 'derecha', 'luz', 'repetir'];
const ids = new Set();
const idUnico = (id, donde) => {
  if (!id) return err(donde, 'falta el campo "id"');
  if (ids.has(id)) err(donde, `el id "${id}" está repetido`);
  ids.add(id);
};

function validarPreguntas(preguntas, donde) {
  if (!Array.isArray(preguntas) || !preguntas.length) return err(donde, 'necesita al menos una pregunta');
  preguntas.forEach((p, i) => {
    const d = `${donde} › pregunta ${i + 1}`;
    if (!p.pregunta) err(d, 'falta el texto "pregunta"');
    if (!Array.isArray(p.opciones) || p.opciones.length < 2) err(d, 'necesita al menos 2 opciones');
    else if (!Number.isInteger(p.correcta) || p.correcta < 0 || p.correcta >= p.opciones.length)
      err(d, `"correcta" debe ser un índice entre 0 y ${p.opciones.length - 1} (la primera opción es 0)`);
  });
}

function validarActividad(a, donde) {
  switch (a.tipo) {
    case 'lectura-karaoke':
      if (!a.texto) err(donde, 'falta "texto"');
      if (a.preguntas) validarPreguntas(a.preguntas, donde);
      break;
    case 'pronunciacion':
      if (!a.idioma) err(donde, 'falta "idioma" (ej. en-US, es-EC)');
      if (!a.frases?.length) err(donde, 'necesita "frases"');
      a.frases?.forEach((f, i) => !f.texto && err(`${donde} › frase ${i + 1}`, 'falta "texto"'));
      break;
    case 'escucha':
      if (!a.dialogo?.length && !a.audio) err(donde, 'necesita "dialogo" o "audio"');
      validarPreguntas(a.preguntas, donde);
      break;
    case 'opcion-multiple':
    case 'carrera':
    case 'globos':
      validarPreguntas(a.preguntas, donde);
      if (a.tipo === 'globos') a.preguntas?.forEach((p, i) => p.opciones?.some((o) => o.length > 28) && aviso(`${donde} › pregunta ${i + 1}`, 'opciones de más de 28 letras no caben bien en un globo'));
      break;
    case 'desliza':
      if ((a.afirmaciones?.length || 0) < 3) err(donde, 'necesita al menos 3 "afirmaciones"');
      a.afirmaciones?.forEach((x, i) => typeof x.verdadero !== 'boolean' && err(`${donde} › afirmación ${i + 1}`, '"verdadero" debe ser true o false'));
      break;
    case 'ordenar':
      if ((a.items?.length || 0) < 3) err(donde, 'necesita al menos 3 "items" (en el orden correcto)');
      if ((a.items?.length || 0) > 8) aviso(donde, 'más de 8 tarjetas es difícil de ordenar en celular');
      break;
    case 'calculo-rapido':
      if (!MODOS_CALCULO[a.modo]) err(donde, `modo desconocido "${a.modo}" (usa: ${Object.keys(MODOS_CALCULO).join(', ')})`);
      if (a.rango && !(a.rango[0] <= a.rango[1])) err(donde, '"rango" debe ser [mínimo, máximo]');
      break;
    case 'atrapar':
      if (!a.objetivo) err(donde, 'falta "objetivo" (lo que el niño debe atrapar)');
      if ((a.correctos?.length || 0) < 3) err(donde, 'necesita al menos 3 "correctos"');
      if ((a.incorrectos?.length || 0) < 2) err(donde, 'necesita al menos 2 "incorrectos"');
      a.correctos?.forEach((c) => a.incorrectos?.includes(c) && err(donde, `"${c}" está en correctos e incorrectos`));
      break;
    case 'sopa-letras':
      if ((a.palabras?.length || 0) < 2) err(donde, 'necesita al menos 2 "palabras"');
      a.palabras?.forEach((p) => p.replace(/s/g, '').length > 12 && err(donde, `"${p}" es demasiado larga (máximo 12 letras)`));
      try { generarSopa(a.palabras || [], { nivel: a.nivel }); } catch { err(donde, 'no se pudo generar la sopa con esas palabras'); }
      break;
    case 'construir-palabra':
      if (!a.items?.length) err(donde, 'necesita "items"');
      a.items?.forEach((x, i) => (!x.palabra || x.palabra.length < 2 || x.palabra.length > 10) && err(`${donde} › ítem ${i + 1}`, '"palabra" debe tener entre 2 y 10 letras'));
      break;
    case 'sopla':
    case 'sintonizador':
    case 'esquiva-atrapa':
    case 'catapulta':
    case 'pesca':
    case 'alimenta':
    case 'carrera-carriles':
    case 'linterna':
    case 'zona-segura':
    case 'kart':
    case 'dj-mezclas':
    case 'oferta-relampago':
    case 'stream-chat':
    case 'emergencias':
    case 'caja-fuerte':
    case 'ritmo':
    case 'chat-misterio':
      if (!a.rondas?.length) err(donde, 'necesita "rondas"');
      validarPreguntas(a.rondas || [], donde);
      (a.rondas || []).forEach((r, i) => {
        if ((r.opciones?.length || 0) > 4) err(`${donde} › ronda ${i + 1}`, 'máximo 4 opciones');
      });
      break;
    case 'laberinto-sensor':
      if (!a.rondas?.length) err(donde, 'necesita "rondas"');
      validarPreguntas(a.rondas || [], donde);
      (a.rondas || []).forEach((r, i) => {
        if ((r.opciones?.length || 0) > 4) err(`${donde} › ronda ${i + 1}`, 'máximo 4 opciones (no caben más bloques en el tablero)');
        if (r.opciones?.some((o) => [...o].length > 14)) aviso(`${donde} › ronda ${i + 1}`, 'opciones de más de 14 letras no caben bien en un bloque');
      });
      break;
    case 'unir':
      if ((a.pares?.length || 0) < 2) err(donde, 'necesita al menos 2 "pares"');
      if ((a.pares?.length || 0) > 6) aviso(donde, 'más de 6 pares es mucho para una pantalla de celular');
      break;
    case 'camara-dedos':
      if (!a.retos?.length) err(donde, 'necesita "retos"');
      a.retos?.forEach((r, i) => (!Number.isInteger(r.respuesta) || r.respuesta < 0 || r.respuesta > 10) && err(`${donde} › reto ${i + 1}`, '"respuesta" debe ser un entero de 0 a 10'));
      break;
    case 'camara-globos':
      if (!a.rondas?.length) err(donde, 'necesita "rondas"');
      a.rondas?.forEach((r, i) => {
        if (!r.consigna) err(`${donde} › ronda ${i + 1}`, 'falta "consigna"');
        if ((r.correctos?.length || 0) < 1 || (r.incorrectos?.length || 0) < 1) err(`${donde} › ronda ${i + 1}`, 'necesita globos correctos e incorrectos');
        if ((r.correctos?.length || 0) + (r.incorrectos?.length || 0) > 8) aviso(`${donde} › ronda ${i + 1}`, 'más de 8 globos no caben bien');
      });
      break;
    case 'camara-clasificar':
    case 'clasificar': {
      const cats = new Set((a.categorias || []).map((c) => c.id));
      if (cats.size < 2) err(donde, 'necesita al menos 2 categorías');
      (a.elementos || []).forEach((e, i) => {
        if (!cats.has(e.categoria)) err(`${donde} › elemento ${i + 1}`, `la categoría "${e.categoria}" no existe`);
      });
      break;
    }
    case 'ordenar-palabras':
      if (!a.frase || a.frase.trim().split(/\s+/).length < 2) err(donde, '"frase" debe tener al menos 2 palabras');
      break;
    case 'entrenar-ia': {
      const cats = new Set((a.categorias || []).map((c) => c.id));
      if (cats.size !== 2) err(donde, 'necesita exactamente 2 categorías');
      const dims = new Set([...(a.ejemplos || []), ...(a.pruebas || [])].map((e) => e.rasgos?.length));
      if (dims.size !== 1) err(donde, 'todos los "rasgos" deben tener la misma cantidad de números');
      [...(a.ejemplos || []), ...(a.pruebas || [])].forEach((e) => {
        if (!cats.has(e.categoria)) err(donde, `"${e.nombre}" usa la categoría inexistente "${e.categoria}"`);
      });
      break;
    }
    case 'robot': {
      if (!Array.isArray(a.mapa) || !a.mapa.length) return err(donde, 'falta "mapa"');
      if (a.mapa.some((f) => /[^.*#]/.test(f))) err(donde, 'el mapa solo admite los caracteres . * #');
      (a.bloques || []).forEach((b) => !BLOQUES.includes(b) && err(donde, `bloque desconocido "${b}"`));
      const nivel = parsearNivel(a);
      if (!nivel.luces.length) err(donde, 'el mapa no tiene luces (*)');
      if (nivel.celdas[nivel.inicio.y]?.[nivel.inicio.x] === 'vacio' || nivel.celdas[nivel.inicio.y]?.[nivel.inicio.x] === undefined)
        err(donde, 'el robot empieza fuera del mapa o sobre un vacío (#)');
      if (!a.solucionEjemplo) {
        aviso(donde, 'sin "solucionEjemplo": no se puede verificar que el nivel tenga solución');
        break;
      }
      const prog = desdeCompacto(a.solucionEjemplo);
      const { victoria } = ejecutar(nivel, prog);
      if (!victoria) err(donde, 'la "solucionEjemplo" NO enciende todas las luces: el nivel podría ser imposible');
      const n = contarBloques(prog);
      if (a.maxBloques && n > a.maxBloques) err(donde, `la solución usa ${n} bloques pero "maxBloques" es ${a.maxBloques}`);
      if (a.optimo && n < a.optimo) aviso(donde, `la solución usa ${n} bloques, menos que "optimo" (${a.optimo})`);
      break;
    }
    case 'simulador':
      if (!SIMULADORES.includes(a.simulador)) err(donde, `simulador desconocido "${a.simulador}" (usa: ${SIMULADORES.join(', ')})`);
      if (a.simulador === 'fracciones')
        (a.config?.retos || []).forEach((r, i) => {
          if (!(r.numerador > 0 && r.numerador <= r.denominador && r.denominador <= 12))
            err(`${donde} › reto ${i + 1}`, 'fracción inválida (numerador ≤ denominador ≤ 12)');
        });
      if (a.simulador === 'circuito' && !a.config?.materiales?.some((m) => m.conduce))
        err(donde, 'el circuito necesita al menos un material que conduzca');
      if (a.simulador === 'monedas') {
        const monedas = a.config?.monedas || [1, 5, 10, 25, 50, 100];
        if (!a.config?.retos?.length) err(donde, 'el simulador de monedas necesita "retos"');
        (a.config?.retos || []).forEach((r, i) => {
          if (!Number.isInteger(r.precio) || r.precio <= 0) err(`${donde} › reto ${i + 1}`, '"precio" va en centavos enteros (ej. 75 = $0,75)');
          // ¿se puede pagar exacto con esas monedas? (las monedas se pueden repetir)
          const posible = Array(r.precio + 1).fill(false);
          posible[0] = true;
          for (let v = 1; v <= r.precio; v++) posible[v] = monedas.some((m) => m <= v && posible[v - m]);
          if (!posible[r.precio]) err(`${donde} › reto ${i + 1}`, `no se puede pagar ${r.precio}¢ exacto con las monedas ${monedas.join(', ')}`);
        });
      }
      if (a.preguntas) validarPreguntas(a.preguntas, donde);
      break;
    case 'senas': {
      if (!a.senas?.length) return err(donde, 'necesita "senas"');
      const vistas = new Map();
      a.senas.forEach((s, i) => {
        const d = `${donde} › seña ${i + 1} (${s.nombre})`;
        if (!s.nombre) err(d, 'falta "nombre"');
        if (!s.dedos) return err(d, 'falta "dedos"');
        DEDOS.forEach((dedo) => {
          if (!(dedo in s.dedos) || ![0, 1, null].includes(s.dedos[dedo])) err(d, `"dedos.${dedo}" debe ser 1, 0 o null`);
        });
        const clave = DEDOS.map((x) => s.dedos[x]).join();
        if (vistas.has(clave)) aviso(d, `tiene la misma forma de dedos que «${vistas.get(clave)}»: la cámara no podrá distinguirlas`);
        vistas.set(clave, s.nombre);
      });
      break;
    }
    case 'patron':
      if (!a.retos?.length) err(donde, 'necesita "retos"');
      (a.retos || []).forEach((r, i) => {
        if (!r.secuencia?.length) err(`${donde} › reto ${i + 1}`, 'falta "secuencia"');
        if (!(r.correcta >= 0 && r.correcta < (r.opciones?.length || 0))) err(`${donde} › reto ${i + 1}`, '"correcta" fuera de rango');
      });
      break;
    case 'memoria':
      if (!a.pares?.length || a.pares.length < 2) err(donde, 'necesita al menos 2 "pares"');
      if (a.pares?.some((p) => !Array.isArray(p) || p.length !== 2)) err(donde, 'cada par debe ser ["texto A", "texto B"]');
      if (a.pares?.length > 8) aviso(donde, 'más de 8 pares puede ser demasiado para niños pequeños');
      break;
    case 'dictado':
      if (!a.items?.length) err(donde, 'necesita "items"');
      (a.items || []).forEach((x, i) => !x.texto?.trim() && err(`${donde} › ítem ${i + 1}`, 'falta "texto"'));
      break;
    case 'completar-letra':
      if (!a.items?.length) err(donde, 'necesita "items"');
      (a.items || []).forEach((x, i) => {
        const d = `${donde} › ítem ${i + 1} (${x.plantilla})`;
        if (!x.plantilla?.includes('_')) err(d, 'la "plantilla" debe tener un _ donde va la letra');
        if (!x.opciones?.includes(x.respuesta)) err(d, `"respuesta" (${x.respuesta}) debe estar dentro de "opciones"`);
        if (new Set(x.opciones || []).size !== (x.opciones || []).length) err(d, 'hay opciones repetidas');
      });
      break;
    case 'tildes':
      if (!a.items?.length) err(donde, 'necesita "items"');
      (a.items || []).forEach((x, i) => {
        const d = `${donde} › ítem ${i + 1} (${x.palabra})`;
        if (quitarTildes(x.palabra || '') !== quitarTildes(x.correcta || '')) err(d, '"palabra" y "correcta" deben ser la misma palabra (solo cambia la tilde)');
        if ((x.correcta?.match(/[áéíóúÁÉÍÓÚ]/g) || []).length > 1) err(d, '"correcta" tiene más de una tilde');
        if (/[áéíóú]/i.test(x.palabra || '')) aviso(d, '"palabra" ya trae tilde; se mostrará sin ella');
      });
      break;
    case 'respiracion':
      if (['inhalar', 'exhalar'].some((k) => a[k] != null && !(a[k] > 0 && a[k] <= 10))) err(donde, 'inhalar/exhalar deben estar entre 1 y 10 segundos');
      break;
    default:
      err(donde, `tipo de actividad desconocido "${a.tipo}"`);
  }
}

if (!MODULOS.length) err('materias', 'falta el catálogo "materias"');
(data.materias || []).forEach((m, i) => idUnico(`materia:${m.id}`, `materia ${i + 1}`));
(data.insignias || []).forEach((ins, i) => {
  idUnico(ins.id, `insignia ${i + 1}`);
  if (ins.criterio?.tipo === 'modulo' && !MODULOS.includes(ins.criterio.modulo))
    err(`insignia ${ins.nombre}`, `la materia "${ins.criterio.modulo}" no existe en "materias"`);
});

const AREAS = (data.areas || []).map((a) => a.id);
(data.materias || []).forEach((m) => m.area && AREAS.length && !AREAS.includes(m.area) && err(`materia ${m.nombre}`, `el área "${m.area}" no existe en "areas"`));

let totalLecciones = 0;
(data.grados || []).forEach((g) => {
  idUnico(g.id, `grado ${g.nombre}`);
  (g.unidades || []).forEach((u) => {
    const du = `${g.nombre} › ${u.titulo}`;
    idUnico(u.id, du);
    (u.lecciones || []).forEach((l) => {
      totalLecciones++;
      const dl = `${du} › ${l.titulo}`;
      idUnico(l.id, dl);
      if (!MODULOS.includes(l.modulo)) err(dl, `módulo "${l.modulo}" inválido (usa: ${MODULOS.join(', ')})`);
      if (!l.actividades?.length) err(dl, 'la lección no tiene actividades');
      (l.actividades || []).forEach((a, i) => validarActividad(a, `${dl} › actividad ${i + 1} (${a.tipo})`));
    });
  });
});

avisos.forEach((a) => console.warn(a));
if (errores.length) {
  errores.forEach((e) => console.error(e));
  console.error(`\n${errores.length} error(es). Corrígelos antes de publicar.`);
  process.exit(1);
}
console.log(`✔ Currículo válido: ${data.grados.length} grados, ${totalLecciones} lecciones, todos los niveles de robot tienen solución.`);
