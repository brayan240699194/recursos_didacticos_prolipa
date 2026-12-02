// Avatares: personajes ilustrados (niñas y niños) y mascotas de emoji.
// Algunos se desbloquean con XP o con días de racha.
// req: null = libre · { xp: n } · { racha: n } (se cuenta la mejor racha lograda).
// `emoji` es la clave que se guarda en el perfil: los personajes usan el prefijo «p:».

const P = (id, nombre, personaje, req = null) => ({ emoji: `p:${id}`, nombre, grupo: 'personajes', personaje, req });

export const PERSONAJES = [
  // Libres
  P('sofia', 'Sofía', { piel: 'clara', pelo: 'castano', peinado: 'largo', acc: 'lazo', ropa: '#F06595', pestanas: true }),
  P('mateo', 'Mateo', { piel: 'media', pelo: 'negro', peinado: 'corto', ropa: '#228BE6' }),
  P('valentina', 'Valentina', { piel: 'canela', pelo: 'negro', peinado: 'coletas', ropa: '#7950F2', pestanas: true }),
  P('thiago', 'Thiago', { piel: 'oscura', pelo: 'negro', peinado: 'rizado', ropa: '#12B886' }),
  P('camila', 'Camila', { piel: 'morena', pelo: 'negro', peinado: 'afro', acc: 'diadema', ropa: '#FAB005', pestanas: true }),
  P('santiago', 'Santiago', { piel: 'clara', pelo: 'rubio', peinado: 'puntas', acc: 'lentes', ropa: '#FD7E14' }),
  P('mia', 'Mía', { piel: 'clara', pelo: 'pelirrojo', peinado: 'bob', acc: 'lentes', ropa: '#15AABF', pestanas: true }),
  P('lucia', 'Lucía', { piel: 'media', pelo: 'castano', peinado: 'trenza', acc: 'flor', ropa: '#40C057', pestanas: true }),
  P('daniel', 'Daniel', { piel: 'canela', pelo: 'castano', peinado: 'lateral', acc: 'audifonos', ropa: '#495057' }),
  P('isabella', 'Isabella', { piel: 'morena', pelo: 'castano', peinado: 'mono', ropa: '#E64980', pestanas: true }),
  P('leo', 'Leo', { piel: 'media', pelo: 'castano', peinado: 'corto', acc: 'gorra', ropa: '#F03E3E' }),
  P('emma', 'Emma', { piel: 'clara', pelo: 'rubio', peinado: 'ondulado', acc: 'audifonos', ropa: '#BE4BDB', pestanas: true }),
  // Por desbloquear
  P('gamer', 'Gamer', { piel: 'canela', pelo: 'azul', peinado: 'puntas', acc: 'audifonos', ropa: '#212529' }, { xp: 150 }),
  P('artista', 'Artista', { piel: 'oscura', pelo: 'lila', peinado: 'rizado', acc: 'flor', ropa: '#F783AC', pestanas: true }, { xp: 300 }),
  P('reina', 'Reina', { piel: 'media', pelo: 'rosa', peinado: 'ondulado', acc: 'corona', ropa: '#AE3EC9', pestanas: true }, { xp: 500 }),
  P('rey', 'Rey', { piel: 'morena', pelo: 'negro', peinado: 'corto', acc: 'corona', ropa: '#1971C2' }, { xp: 500 }),
  P('heroina', 'Superheroína', { piel: 'clara', pelo: 'negro', peinado: 'largo', acc: 'antifaz', ropa: '#E03131', pestanas: true }, { racha: 5 }),
  P('heroe', 'Superhéroe', { piel: 'canela', pelo: 'castano', peinado: 'lateral', acc: 'antifaz', ropa: '#1C7ED6' }, { racha: 5 }),
  P('astronauta-a', 'Astronauta', { piel: 'morena', pelo: 'negro', peinado: 'mono', acc: 'astronauta', ropa: '#F8F9FA', pestanas: true }, { xp: 1000 }),
  P('astronauta-o', 'Astronauta', { piel: 'clara', pelo: 'rubio', peinado: 'corto', acc: 'astronauta', ropa: '#DEE2E6' }, { racha: 10 }),
];

const M = (emoji, nombre, req = null) => ({ emoji, nombre, grupo: 'mascotas', req });
export const MASCOTAS = [
  M('🐱', 'Gatito'), M('🐶', 'Perrito'), M('🐼', 'Panda'), M('🦊', 'Zorro'), M('🐸', 'Rana'), M('🦋', 'Mariposa'),
  M('🐯', 'Tigre', { xp: 100 }), M('🦁', 'León', { xp: 250 }), M('🚀', 'Cohete', { xp: 400 }), M('🦄', 'Unicornio', { xp: 600 }),
  M('🐲', 'Dragón', { xp: 1000 }), M('🔥', 'Llama', { racha: 3 }), M('⭐', 'Estrella', { racha: 7 }), M('🏆', 'Campeón', { racha: 14 }),
];

export const AVATARES = [...PERSONAJES, ...MASCOTAS];

const PORCLAVE = new Map(PERSONAJES.map((a) => [a.emoji, a.personaje]));
/** Datos de dibujo de un personaje a partir de la clave guardada (o null si es un emoji). */
export const personajeDe = (clave) => (typeof clave === 'string' && clave.startsWith('p:') ? PORCLAVE.get(clave) || null : null);

export function desbloqueado(a, xp = 0, mejorRacha = 0) {
  if (!a.req) return true;
  if (a.req.xp) return xp >= a.req.xp;
  if (a.req.racha) return mejorRacha >= a.req.racha;
  return true;
}

export const textoRequisito = (a) => (a.req?.xp ? `${a.req.xp} XP` : a.req?.racha ? `${a.req.racha} días de racha` : '');
