// Genera las siluetas de los mapas de países (Europa, África, Asia) a partir de Natural Earth (dominio público).
//   node scripts/generar-geometria-mapas.mjs <ne_10m_admin_0_countries.geojson> [europa|africa|asia]
// Descarga: https://raw.githubusercontent.com/nvkelso/natural-earth-vector/master/geojson/ne_10m_admin_0_countries.geojson
// Escribe src/dominio/juegos/mapas/<continente>Geometria.js (no se edita a mano). Los ids salen de mapas/<continente>.js.
import fs from 'node:fs';
import { EUROPA } from '../src/dominio/juegos/mapas/europa.js';
import { AFRICA } from '../src/dominio/juegos/mapas/africa.js';
import { ASIA } from '../src/dominio/juegos/mapas/asia.js';

// ventana (grados), escala (unidades por grado de latitud) y K (reducción horizontal ≈ cos de la latitud media)
const MAPAS = {
  europa: { datos: EUROPA, lon0: -25, lon1: 45, latSup: 71.5, latInf: 34.5, S: 14.5, K: 0.62 },
  africa: { datos: AFRICA, lon0: -26, lon1: 60, latSup: 38, latInf: -36, S: 7, K: 1, alias: { SOL: 'SOM', SDS: 'SSD' } },
  asia: { datos: ASIA, lon0: 25, lon1: 147, latSup: 56, latInf: -12, S: 5.4, K: 0.85 },
};
const UMBRAL_PEQUENO = 2.6; // en «grados cuadrados»: por debajo se dibuja además un punto para poder tocarlo

function dp(pts, e) {
  if (pts.length < 3) return pts;
  const [a, b] = [pts[0], pts.at(-1)]; let mx = 0, mi = 0;
  for (let i = 1; i < pts.length - 1; i++) {
    const [x, y] = pts[i]; const dx = b[0] - a[0], dy = b[1] - a[1]; const l = dx * dx + dy * dy;
    const t = l ? Math.max(0, Math.min(1, ((x - a[0]) * dx + (y - a[1]) * dy) / l)) : 0;
    const dd = Math.hypot(x - a[0] - t * dx, y - a[1] - t * dy); if (dd > mx) { mx = dd; mi = i; }
  }
  return mx > e ? [...dp(pts.slice(0, mi + 1), e).slice(0, -1), ...dp(pts.slice(mi), e)] : [a, b];
}
const area = (r) => Math.abs(r.reduce((s, p, i) => { const q = r[(i + 1) % r.length]; return s + p[0] * q[1] - q[0] * p[1]; }, 0) / 2);

/** Recorta un anillo a la ventana (Sutherland–Hodgman). */
function recortar(anillo, [x0, y0, x1, y1]) {
  const bordes = [
    [(p) => p[0] >= x0, (a, b) => [x0, a[1] + ((b[1] - a[1]) * (x0 - a[0])) / (b[0] - a[0])]],
    [(p) => p[0] <= x1, (a, b) => [x1, a[1] + ((b[1] - a[1]) * (x1 - a[0])) / (b[0] - a[0])]],
    [(p) => p[1] >= y0, (a, b) => [a[0] + ((b[0] - a[0]) * (y0 - a[1])) / (b[1] - a[1]), y0]],
    [(p) => p[1] <= y1, (a, b) => [a[0] + ((b[0] - a[0]) * (y1 - a[1])) / (b[1] - a[1]), y1]],
  ];
  let sal = anillo;
  for (const [dentro, cruce] of bordes) {
    const ent = sal; sal = [];
    ent.forEach((p, i) => {
      const q = ent[(i + ent.length - 1) % ent.length];
      if (dentro(p)) { if (!dentro(q)) sal.push(cruce(q, p)); sal.push(p); } else if (dentro(q)) sal.push(cruce(q, p));
    });
    if (!sal.length) break;
  }
  return sal;
}

const [,, archivo, solo] = process.argv;
if (!archivo) { console.error('Uso: node scripts/generar-geometria-mapas.mjs <geojson de países> [europa|africa|asia]'); process.exit(1); }
const geo = JSON.parse(fs.readFileSync(archivo, 'utf8'));
const r1 = (n) => Math.round(n * 10) / 10;

for (const [clave, M] of Object.entries(MAPAS)) {
  if (solo && solo !== clave) continue;
  const ids = M.datos.PAISES.map((p) => p.id);
  const proj = ([lo, la]) => [(lo - M.lon0) * M.K * M.S, (M.latSup - la) * M.S];
  const ventana = [M.lon0, M.latInf, M.lon1, M.latSup];
  const out = {};
  for (const f of geo.features) {
    const p = f.properties;
    let id = p.ADM0_A3; if (M.alias?.[id]) id = M.alias[id];
    if (!ids.includes(id)) continue;
    const polys = f.geometry.type === 'Polygon' ? [f.geometry.coordinates] : f.geometry.coordinates;
    out[id] ??= { d: '', mayor: null, grados2: 0 };
    for (const poly of polys) {
      const cortado = recortar(poly[0], ventana);
      if (cortado.length < 3) continue;
      out[id].grados2 += area(cortado) * Math.cos((cortado[0][1] * Math.PI) / 180);
      const s = dp(cortado.map(proj), 0.8);
      const a = area(s);
      if (s.length < 4 || a < 1.5) continue;
      out[id].d += 'M' + s.map(([x, y]) => `${r1(x)} ${r1(y)}`).join('L') + 'Z';
      if (!out[id].mayor || a > out[id].mayor.a) out[id].mayor = { a, ring: s };
    }
  }
  const faltan = ids.filter((i) => !out[i]?.mayor);
  if (faltan.length) console.warn(`${clave}: sin geometría → ${faltan.join(', ')}`);
  const lineas = [];
  for (const id of ids) {
    const g = out[id]; if (!g?.mayor) continue;
    const xs = g.mayor.ring.map((q) => q[0]), ys = g.mayor.ring.map((q) => q[1]);
    const pequeno = g.grados2 < UMBRAL_PEQUENO;
    lineas.push(`  ${id}: { d: '${g.d}', cx: ${Math.round((Math.min(...xs) + Math.max(...xs)) / 2)}, cy: ${Math.round((Math.min(...ys) + Math.max(...ys)) / 2)}${pequeno ? ', pequeno: true' : ''} },`);
  }
  const ancho = Math.round((M.lon1 - M.lon0) * M.K * M.S), alto = Math.round((M.latSup - M.latInf) * M.S);
  const js = `// Siluetas de los países de ${M.datos.titulo.replace('Mapa de ', '')} (datos de Natural Earth, dominio público), simplificadas.
// Generado con scripts/generar-geometria-mapas.mjs; no se edita a mano. \`pequeno: true\` = se dibuja además un punto para poder tocarlo.
export const ANCHO = ${ancho};
export const ALTO = ${alto};
export const GEOMETRIA = {
${lineas.join('\n')}
};
`;
  fs.writeFileSync(new URL(`../src/dominio/juegos/mapas/${clave}Geometria.js`, import.meta.url), js);
  console.log(clave, `${lineas.length}/${ids.length} países`, `${Math.round(js.length / 1024)} KB`, 'pequeños:', lineas.filter((l) => l.includes('pequeno')).length);
}
