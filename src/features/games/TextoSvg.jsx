import { useEffect, useMemo, useState } from 'react';

// Texto de SVG «horneado» como imagen.
// Chrome vuelve a maquetar el texto de un SVG cada vez que cambia la escala de su grupo,
// y en los juegos los carteles se acercan (cambian de escala) en cada cuadro: con varias
// etiquetas el móvil baja a ~20 fps. Una imagen se escala sin coste, así que dibujamos
// el texto una vez en un canvas (a 4× para que se vea nítido) y lo usamos como <image>.
// Mientras la fuente web no esté cargada se usa el <text> normal.

const ESCALA = 4;
const cache = new Map();
let fuente = null;

function familia() {
  if (!fuente) fuente = getComputedStyle(document.body).fontFamily || 'sans-serif';
  return fuente;
}

function hornear({ lineas, tam, inter, fill, peso }) {
  const clave = `${lineas.join('\n')}|${tam}|${inter}|${fill}|${peso}`;
  const hecho = cache.get(clave);
  if (hecho) return hecho;
  const canvas = document.createElement('canvas');
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;
  const font = `${peso} ${tam}px ${familia()}`;
  ctx.font = font;
  const ancho = Math.ceil(Math.max(1, ...lineas.map((l) => ctx.measureText(l).width))) + 4;
  const alto = Math.ceil((lineas.length - 1) * inter + tam * 1.4) + 4;
  canvas.width = ancho * ESCALA;
  canvas.height = alto * ESCALA;
  ctx.scale(ESCALA, ESCALA);
  ctx.font = font;
  ctx.fillStyle = fill;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  const y0 = alto / 2 - ((lineas.length - 1) * inter) / 2;
  lineas.forEach((l, n) => ctx.fillText(l, ancho / 2, y0 + n * inter));
  const r = { url: canvas.toDataURL('image/png'), ancho, alto };
  if (cache.size > 300) cache.clear();
  cache.set(clave, r);
  return r;
}

function fuenteLista(peso, tam) {
  try {
    return typeof document !== 'undefined' && (!document.fonts || document.fonts.check(`${peso} ${tam}px ${familia()}`));
  } catch {
    return true;
  }
}

/**
 * Bloque de texto centrado en (cx, cy). Mismas medidas que el patrón <text>/<tspan>
 * de los juegos: `tam` = tamaño de letra, `inter` = distancia entre líneas.
 */
export default function TextoSvg({ lineas, tam, inter = tam * 1.12, cx = 0, cy = 0, fill = '#0f172a', peso = 900 }) {
  const [lista, setLista] = useState(() => fuenteLista(peso, tam));
  useEffect(() => {
    if (lista || !document.fonts?.ready) return undefined;
    let vivo = true;
    document.fonts.ready.then(() => vivo && setLista(true));
    return () => {
      vivo = false;
    };
  }, [lista]);
  const clave = lineas.join('\n');
  const img = useMemo(() => (lista ? hornear({ lineas, tam, inter, fill, peso }) : null), [lista, clave, tam, inter, fill, peso]); // eslint-disable-line react-hooks/exhaustive-deps

  if (!img)
    return (
      <text x={cx} y={cy - ((lineas.length - 1) * inter) / 2} textAnchor="middle" dominantBaseline="central" fill={fill} fontWeight={peso} fontSize={tam} style={{ pointerEvents: 'none' }}>
        {lineas.map((l, n) => (
          <tspan key={n} x={cx} dy={n ? inter : 0}>
            {l}
          </tspan>
        ))}
      </text>
    );
  return (
    <image
      href={img.url}
      x={cx - img.ancho / 2}
      y={cy - img.alto / 2}
      width={img.ancho}
      height={img.alto}
      preserveAspectRatio="none"
      style={{ pointerEvents: 'none' }}
      aria-hidden="true"
    />
  );
}
