// Avatares de emoji. Algunos se desbloquean con XP o con días de racha.
// req: null = libre · { xp: n } · { racha: n } (se cuenta la mejor racha lograda).
export const AVATARES = [
  { emoji: '🙂', nombre: 'Sonrisa', req: null },
  { emoji: '🐱', nombre: 'Gatito', req: null },
  { emoji: '🐶', nombre: 'Perrito', req: null },
  { emoji: '🐼', nombre: 'Panda', req: null },
  { emoji: '🦊', nombre: 'Zorro', req: null },
  { emoji: '🐸', nombre: 'Rana', req: null },
  { emoji: '🐯', nombre: 'Tigre', req: { xp: 100 } },
  { emoji: '🦁', nombre: 'León', req: { xp: 250 } },
  { emoji: '🚀', nombre: 'Cohete', req: { xp: 400 } },
  { emoji: '🦄', nombre: 'Unicornio', req: { xp: 600 } },
  { emoji: '🐲', nombre: 'Dragón', req: { xp: 1000 } },
  { emoji: '🔥', nombre: 'Llama', req: { racha: 3 } },
  { emoji: '⭐', nombre: 'Estrella', req: { racha: 7 } },
  { emoji: '🏆', nombre: 'Campeón', req: { racha: 14 } },
];

export function desbloqueado(a, xp = 0, mejorRacha = 0) {
  if (!a.req) return true;
  if (a.req.xp) return xp >= a.req.xp;
  if (a.req.racha) return mejorRacha >= a.req.racha;
  return true;
}

export const textoRequisito = (a) => (a.req?.xp ? `${a.req.xp} XP` : a.req?.racha ? `${a.req.racha} días de racha` : '');
