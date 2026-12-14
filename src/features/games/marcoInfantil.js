// Estilo infantil MODERNO (colores para primaria) compartido por los juegos. Referencia visual: «Fracciones».
// Lenguaje: fondo con degradado pastel suave; cinta de la consigna con degradado de dos tonos fuertes y letra blanca
// (contraste ≥ 4,5:1, WCAG AA); chips blancos con texto de color; escena con borde fino claro y sombra difusa de color
// (nada de sombras sólidas ni bordes gruesos); botones de respuesta blancos teñidos, cada uno con su color, que suben
// al pasar el mouse y se hunden un poco al tocarlos; correcta = verde con degradado, fallada = apagada.
//
// Juegos con tarjeta propia: `<div className="tarjeta ki-<juego>">`, la fila de la pregunta con `ki-consigna`, los botones
// de respuesta con `ki-op` (y `ki-ok` / `ki-mal` al resolver) y `<style>{cssMarcoInfantil('ki-<juego>', PALETAS.x)}</style>`.
// Juegos de `MarcoRondas`: `juego.clase` + `juego.estilos = cssRondasInfantil('mj-<juego>', PALETAS.x)`.

/** Colores de las respuestas (uno por botón, en orden): bordes y acentos; el texto va en la tinta normal. */
const COLORES_OP = ['#6366f1', '#ec4899', '#06b6d4', '#f59e0b', '#8b5cf6', '#10b981'];

/** Sombra difusa de color (moderna) en lugar de la sombra sólida de antes. */
const sombra = (k, y = 14, r = 30, s = -16) => `0 ${y}px ${r}px ${s}px ${k}`;

/**
 * @param {string} c clase propia del juego (p. ej. `ki-kart`).
 * @param {{ claro: string[], oscuro: string[], borde: string, bordeOscuro: string, fuerte: string, fuerte2: string,
 *   sombra: string, escena: string, escenaSombra: string }} p paleta de `PALETAS`.
 */
export function cssMarcoInfantil(c, p) {
  const fondo = `linear-gradient(150deg, ${p.claro[0]} 0%, ${p.claro[1]} 55%, ${p.claro[2]} 100%)`;
  const fondoOscuro = `linear-gradient(150deg, ${p.oscuro[0]} 0%, ${p.oscuro[1]} 55%, ${p.oscuro[2]} 100%)`;
  const cinta = `linear-gradient(100deg, ${p.fuerte} 0%, ${p.fuerte2} 100%)`;
  const ops = COLORES_OP.map((k, n) => `.${c} .ki-op:nth-child(${COLORES_OP.length}n+${n + 1}) { --k: ${k}; }`).join('\n');
  return `
.tarjeta.${c}, .vista-completa .ajuste-caja > .modo-juego > .tarjeta.${c} { background: ${fondo} !important; border: 2px solid ${p.borde} !important; border-radius: 1.75rem; }
:root.oscuro .tarjeta.${c}, :root.oscuro .vista-completa .ajuste-caja > .modo-juego > .tarjeta.${c} { background: ${fondoOscuro} !important; border-color: ${p.bordeOscuro} !important; }
.${c} .ki-consigna { align-items: center; background: ${cinta}; color: #fff; border-radius: 1.25rem; box-shadow: ${sombra(p.fuerte, 10, 24, -12)}; padding: .45rem .7rem; }
.${c} .ki-consigna :is(h2, p) { color: #fff !important; }
.${c} .ki-consigna button { background: #ffffffe6; color: ${p.fuerte}; border-color: transparent; }
.tarjeta.${c} > .mb-3.space-y-2 .tabular-nums { background: #fff; color: ${p.fuerte}; box-shadow: inset 0 0 0 2px ${p.borde}, ${sombra(p.fuerte, 4, 12, -6)}; border-radius: 999px; padding: .1rem .6rem; font-weight: 900; }
.tarjeta.${c} > div > div > .chip:not(button), .tarjeta.${c} > div > .chip:not(button) { background: #fff; color: ${p.fuerte}; box-shadow: inset 0 0 0 2px ${p.borde}, ${sombra(p.fuerte, 4, 12, -6)}; font-weight: 900; }
:root.oscuro .tarjeta.${c} > .mb-3.space-y-2 .tabular-nums, :root.oscuro .tarjeta.${c} > div > div > .chip:not(button), :root.oscuro .tarjeta.${c} > div > .chip:not(button) { background: #ffffff14; color: #fff; box-shadow: inset 0 0 0 2px ${p.bordeOscuro}; }
/* Botones con forma de chip («Cambiar modo»): blancos con borde suave; ámbar en el segundo toque (confirmar). */
.tarjeta.${c} button.chip { background: var(--color-superficie); color: var(--color-tinta); box-shadow: inset 0 0 0 2px ${p.borde}, ${sombra(p.fuerte, 4, 12, -6)}; font-weight: 900; }
.tarjeta.${c} button.chip.bg-amber-100 { background: #fef3c7; color: #92400e; box-shadow: inset 0 0 0 2px #f59e0b; }
.${c} .escenario { border-radius: 1.6rem; box-shadow: 0 0 0 2px ${p.borde}, ${sombra(p.fuerte, 18, 40, -20)}; }
:root.oscuro .${c} .escenario { box-shadow: 0 0 0 2px ${p.bordeOscuro}, 0 18px 40px -18px #000; }
.${c} p[role="status"].text-suave { color: ${p.fuerte}; }
:root.oscuro .${c} p[role="status"].text-suave { color: color-mix(in srgb, ${p.fuerte} 40%, #fff); }
.${c} .ki-panel { background: color-mix(in srgb, var(--color-superficie) 88%, transparent); border: 2px solid ${p.borde}; border-radius: 1.5rem; box-shadow: ${sombra(p.fuerte, 16, 36, -20)}; backdrop-filter: blur(6px); }
:root.oscuro .${c} .ki-panel { border-color: ${p.bordeOscuro}; box-shadow: 0 16px 36px -20px #000; }
:root.oscuro .${c} .ki-panel :is(span, p) { color: var(--color-tinta); }
.${c} .ki-tecla { border: 2px solid color-mix(in srgb, ${p.fuerte} 45%, transparent); background: linear-gradient(160deg, color-mix(in srgb, ${p.fuerte} 10%, var(--color-superficie)), var(--color-superficie)); color: ${p.fuerte}; box-shadow: ${sombra(p.fuerte, 8, 18, -12)}; transition: transform .15s, box-shadow .15s; }
:root.oscuro .${c} .ki-tecla { color: color-mix(in srgb, ${p.fuerte} 40%, #fff); }
.${c} .ki-tecla:not(:disabled):hover { transform: translateY(-2px); }
.${c} .ki-tecla:not(:disabled):active { transform: translateY(1px) scale(.97); box-shadow: none; }
.${c} .ki-tecla-llena { background: ${cinta}; color: #fff; border: 0; box-shadow: ${sombra(p.fuerte, 10, 22, -10)}; }
.${c} .ki-tecla-llena:not(:disabled):active { transform: translateY(1px) scale(.97); box-shadow: none; }
.${c} .ki-op { --k: #6366f1; border: 2px solid color-mix(in srgb, var(--k) 50%, transparent); background: linear-gradient(160deg, color-mix(in srgb, var(--k) 12%, var(--color-superficie)), var(--color-superficie)); color: var(--color-tinta); border-radius: 1.25rem; box-shadow: ${sombra('var(--k)', 8, 18, -12)}; transition: transform .15s, box-shadow .15s, opacity .2s, border-color .15s; }
${ops}
.${c} .ki-op:not(:disabled):hover { transform: translateY(-3px); border-color: var(--k); box-shadow: ${sombra('var(--k)', 14, 24, -12)}; }
.${c} .ki-op:not(:disabled):active { transform: translateY(1px) scale(.98); box-shadow: none; }
.${c} .ki-op.ki-ok { background: linear-gradient(150deg, #059669, #047857); border-color: #047857; color: #fff; box-shadow: ${sombra('#10b981', 12, 26, -12)}; opacity: 1; }
.${c} .ki-op.ki-mal { opacity: .4; box-shadow: none; }
@media (max-width: 640px) {
  .modo-juego > .tarjeta.${c} { padding: .5rem; }
  .${c} .escenario { box-shadow: 0 0 0 2px ${p.borde}, ${sombra(p.fuerte, 10, 24, -14)}; }
}
`;
}

/** Paletas listas (una por juego). `fuerte` y `fuerte2` llevan letra blanca encima: ambos con contraste ≥ 4,5:1. */
export const PALETAS = {
  naranja: { claro: ['#fff7ed', '#fff1f2', '#fefce8'], oscuro: ['#22160f', '#241319', '#1c1a12'], borde: '#fed7aa', bordeOscuro: '#9a3412', fuerte: '#c2410c', fuerte2: '#be123c', sombra: '#9a3412', escena: '#fdba74', escenaSombra: '#c2410c' },
  rosa: { claro: ['#fdf2f8', '#faf5ff', '#fff1f2'], oscuro: ['#24111d', '#1f1430', '#231218'], borde: '#fbcfe8', bordeOscuro: '#9d174d', fuerte: '#be185d', fuerte2: '#c026d3', sombra: '#9d174d', escena: '#f9a8d4', escenaSombra: '#be185d' },
  celeste: { claro: ['#f0f9ff', '#eef2ff', '#ecfeff'], oscuro: ['#0f1d2e', '#151a33', '#0d2129'], borde: '#bae6fd', bordeOscuro: '#0369a1', fuerte: '#0369a1', fuerte2: '#4f46e5', sombra: '#075985', escena: '#7dd3fc', escenaSombra: '#0369a1' },
  violeta: { claro: ['#f5f3ff', '#fdf4ff', '#eef2ff'], oscuro: ['#1b1533', '#22142e', '#151a33'], borde: '#ddd6fe', bordeOscuro: '#5b21b6', fuerte: '#7c3aed', fuerte2: '#a21caf', sombra: '#5b21b6', escena: '#c4b5fd', escenaSombra: '#6d28d9' },
  turquesa: { claro: ['#f0fdfa', '#ecfeff', '#f0f9ff'], oscuro: ['#0c211e', '#0d2129', '#0f1d2e'], borde: '#99f6e4', bordeOscuro: '#0f766e', fuerte: '#0f766e', fuerte2: '#0369a1', sombra: '#115e59', escena: '#5eead4', escenaSombra: '#0f766e' },
  verde: { claro: ['#f0fdf4', '#f0fdfa', '#fefce8'], oscuro: ['#0f2016', '#0c211e', '#1a1d10'], borde: '#bbf7d0', bordeOscuro: '#166534', fuerte: '#15803d', fuerte2: '#0f766e', sombra: '#166534', escena: '#86efac', escenaSombra: '#15803d' },
  indigo: { claro: ['#eef2ff', '#fdf4ff', '#ecfeff'], oscuro: ['#151a33', '#1f1733', '#0d2129'], borde: '#c7d2fe', bordeOscuro: '#3730a3', fuerte: '#4f46e5', fuerte2: '#7c3aed', sombra: '#3730a3', escena: '#a5b4fc', escenaSombra: '#4338ca' },
};

/**
 * Mismo tema para los juegos de `MarcoRondas`: se pasa en `juego.clase` y `juego.estilos`.
 * @param {string} c clase propia (p. ej. `mj-mapa`).
 * @param {object} p paleta de `PALETAS`.
 * @param {{ figuraClara?: boolean, opColores?: boolean }} [o] `figuraClara`: la escena se queda clara en tema oscuro
 *   (mapas, láminas, dibujos); `opColores`: cada respuesta de un color (falso en frases que deben leerse juntas).
 */
export function cssRondasInfantil(c, p, { figuraClara = true, opColores = true } = {}) {
  const fondo = `linear-gradient(150deg, ${p.claro[0]} 0%, ${p.claro[1]} 55%, ${p.claro[2]} 100%)`;
  const fondoOscuro = `linear-gradient(150deg, ${p.oscuro[0]} 0%, ${p.oscuro[1]} 55%, ${p.oscuro[2]} 100%)`;
  const cinta = `linear-gradient(100deg, ${p.fuerte} 0%, ${p.fuerte2} 100%)`;
  const vc = '.vista-completa .ajuste-caja > .modo-juego > ';
  const ops = opColores
    ? COLORES_OP.slice(1, 4).map((k, n) => `.${c} .mj-opcion:nth-child(4n+${n + 2}) { --k: ${k}; }`).join('\n')
    : '';
  const figuraOscura = figuraClara
    ? `:root.oscuro .mj.${c} .mj-figura { background: #f1f5f9; border-color: ${p.bordeOscuro}; box-shadow: 0 18px 40px -18px #000; color: #0f172a; --mj-lienzo: #f1f5f9; }`
    : `:root.oscuro .mj.${c} .mj-figura { border-color: ${p.bordeOscuro}; box-shadow: 0 18px 40px -18px #000; }`;
  return `
.mj.${c}, ${vc}.mj.${c} { background: ${fondo} !important; border: 2px solid ${p.borde} !important; border-radius: 1.75rem; }
:root.oscuro .mj.${c}, :root.oscuro ${vc}.mj.${c} { background: ${fondoOscuro} !important; border-color: ${p.bordeOscuro} !important; }
.${c} .mj-marcador :is(.chip, .tabular-nums) { background: #fff; color: ${p.fuerte}; border: 2px solid ${p.borde}; border-radius: 999px; padding: .05rem .6rem; font-weight: 900; box-shadow: ${sombra(p.fuerte, 4, 12, -6)}; }
:root.oscuro .${c} .mj-marcador :is(.chip, .tabular-nums) { background: #ffffff14; color: #fff; border-color: ${p.bordeOscuro}; }
.mj.${c} .mj-pregunta { background: ${cinta}; color: #fff; border-radius: 1.25rem; box-shadow: ${sombra(p.fuerte, 10, 24, -12)}; }
.${c} .mj-pregunta :is(p, span) { color: #fff; }
.${c} .mj-pregunta button { background: #ffffffe6; color: ${p.fuerte}; }
.mj.${c} .mj-figura { background-color: #fff; border: 2px solid ${p.borde}; border-radius: 1.75rem; box-shadow: ${sombra(p.fuerte, 18, 40, -20)}; --mj-lienzo: #fff; }
${figuraOscura}
.mj.${c} .mj-panel, .vista-completa .ajuste-caja > .modo-juego .mj.${c} .mj-panel { background: color-mix(in srgb, var(--color-superficie) 88%, transparent); border: 2px solid ${p.borde}; border-radius: 1.75rem; box-shadow: ${sombra(p.fuerte, 18, 40, -22)}; padding: .75rem; backdrop-filter: blur(6px); }
:root.oscuro .mj.${c} .mj-panel, :root.oscuro .vista-completa .ajuste-caja > .modo-juego .mj.${c} .mj-panel { border-color: ${p.bordeOscuro}; box-shadow: 0 18px 40px -20px #000; }
.${c} .mj-estado:not(.mj-rojo) { color: ${p.fuerte}; } :root.oscuro .${c} .mj-estado:not(.mj-rojo) { color: color-mix(in srgb, ${p.fuerte} 40%, #fff); }
.${c} .mj-opcion { --k: ${opColores ? COLORES_OP[0] : p.fuerte}; border: 2px solid color-mix(in srgb, var(--k) 50%, transparent); border-radius: 1.25rem; font-weight: 900; background: linear-gradient(160deg, color-mix(in srgb, var(--k) 12%, var(--mj-tarjeta)), var(--mj-tarjeta)); box-shadow: ${sombra('var(--k)', 8, 18, -12)}; transition: transform .15s, box-shadow .15s, border-color .15s; }
${ops}
.${c} .mj-opcion:not(:disabled):hover { transform: translateY(-3px); border-color: var(--k); box-shadow: ${sombra('var(--k)', 14, 24, -12)}; }
.${c} .mj-opcion:not(:disabled):active { transform: translateY(1px) scale(.98); box-shadow: none; }
.${c} .mj-opcion.mj-bien { background: linear-gradient(150deg, #059669, #047857); border-color: #047857 !important; box-shadow: ${sombra('#10b981', 12, 26, -12)}; color: #fff; }
.${c} .mj-opcion.mj-mal { opacity: .4; box-shadow: none; }
@media (max-width: 640px) {
  .mj.${c} { padding: .5rem; }
  ${vc}.mj.${c} { border-radius: 0; border-width: 0 !important; }
  .mj.${c} .mj-figura { padding: 0; }
  .mj.${c} .mj-panel { padding: .5rem; }
}
@media ((min-width: 768px) or (orientation: landscape)) and (max-height: 520px) { .${c} .mj-opcion { box-shadow: none; } }
/* Animaciones: solo CSS (no tocan la lógica). «backwards» para que, al terminar, :active pueda hundir el botón. */
@keyframes ki-pop { from { opacity: 0; transform: scale(.8) translateY(10px); } 70% { opacity: 1; transform: scale(1.04); } }
@keyframes ki-bien { 0% { transform: scale(1); } 35% { transform: scale(1.12) rotate(-2deg); } 65% { transform: scale(.97) rotate(1deg); } 100% { transform: scale(1); } }
@keyframes ki-mal { 0%, 100% { transform: none; } 20% { transform: translateX(-7px) rotate(-2deg); } 40% { transform: translateX(6px) rotate(2deg); } 60% { transform: translateX(-4px); } 80% { transform: translateX(3px); } }
@keyframes ki-baja { from { opacity: 0; transform: translateY(-12px) scale(.97); } }
@keyframes ki-flota { 0%, 100% { transform: translateY(0); } 50% { transform: translateY(-4px); } }
.${c} .mj-opcion { animation: ki-pop .42s cubic-bezier(.34,1.56,.64,1) backwards; }
.${c} .mj-opcion:nth-child(2) { animation-delay: .06s; } .${c} .mj-opcion:nth-child(3) { animation-delay: .12s; } .${c} .mj-opcion:nth-child(4) { animation-delay: .18s; } .${c} .mj-opcion:nth-child(n+5) { animation-delay: .22s; }
.${c} .mj-opcion.mj-bien { animation: ki-bien .6s cubic-bezier(.34,1.56,.64,1); }
.${c} .mj-opcion.mj-mal { animation: ki-mal .45s ease-in-out; }
.mj.${c} .mj-pregunta { animation: ki-baja .45s cubic-bezier(.34,1.56,.64,1) backwards; }
.mj.${c} .mj-figura { animation: ki-pop .5s cubic-bezier(.34,1.56,.64,1) backwards; }
.mj.${c} .mj-figura.mj-celebra { animation: mj-pop .5s ease-out; }
.${c} .mj-marcador .chip:first-child { animation: ki-flota 2.6s ease-in-out infinite; }
@media (prefers-reduced-motion: reduce) { .${c} :is(.mj-opcion, .mj-pregunta, .mj-figura, .chip) { animation: none !important; } }
`;
}
