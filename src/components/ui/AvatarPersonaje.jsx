// Avatares ilustrados (SVG vectorial, sin imágenes externas: funcionan sin internet).
// Un personaje se describe con piel, peinado, color de pelo, ropa y accesorio.

export const PIELES = { clara: '#FFD9B8', media: '#F1B98A', canela: '#D9935F', morena: '#A8693E', oscura: '#7A4A2A' };
export const PELOS = { negro: '#2B2118', castano: '#6B3E1F', rubio: '#E8B84A', pelirrojo: '#C4532B', azul: '#3B5BDB', rosa: '#E64980', lila: '#9C6ADE' };

const oscurecer = (hex, t = 0.18) => {
  const n = parseInt(hex.slice(1), 16);
  const c = (v) => Math.round(v * (1 - t));
  return `rgb(${c(n >> 16)}, ${c((n >> 8) & 255)}, ${c(n & 255)})`;
};

/* ---------- Pelo: capa trasera (detrás de la cabeza) ---------- */
function PeloAtras({ estilo, c }) {
  switch (estilo) {
    case 'largo':
      return <path d="M25 46 C23 24 37 16 50 16 C63 16 77 24 75 46 L78 84 C70 90 60 86 58 78 L42 78 C40 86 30 90 22 84 Z" fill={c} />;
    case 'ondulado':
      return <path d="M25 46 C22 23 37 15 50 15 C63 15 78 23 75 46 C80 56 74 62 79 70 C82 80 72 88 64 82 L36 82 C28 88 18 80 21 70 C26 62 20 56 25 46 Z" fill={c} />;
    case 'bob':
      return <path d="M25 48 C23 25 37 17 50 17 C63 17 77 25 75 48 L76 64 C70 68 64 66 62 62 L38 62 C36 66 30 68 24 64 Z" fill={c} />;
    case 'coletas':
      return (
        <g fill={c}>
          <circle cx="21" cy="44" r="10" />
          <circle cx="16" cy="56" r="8" />
          <circle cx="79" cy="44" r="10" />
          <circle cx="84" cy="56" r="8" />
        </g>
      );
    case 'trenza':
      return (
        <g fill={c}>
          <path d="M26 46 C24 25 37 17 50 17 C63 17 76 25 74 46 Z" />
          {[58, 67, 76, 85].map((y, i) => <ellipse key={y} cx={72 - i * 0.5} cy={y} rx="7" ry="5.5" />)}
          <path d="M68 90 l4 8 l4 -8 Z" />
        </g>
      );
    case 'rizado':
      return (
        <g fill={c}>
          {[[30, 30], [40, 22], [52, 19], [63, 23], [71, 32], [76, 44], [24, 44], [27, 56], [74, 56]].map(([x, y]) => <circle key={`${x}-${y}`} cx={x} cy={y} r="10" />)}
        </g>
      );
    case 'afro':
      return <circle cx="50" cy="40" r="31" fill={c} />;
    case 'mono':
      return <circle cx="50" cy="17" r="10" fill={c} />;
    default:
      return null;
  }
}

/* ---------- Pelo: capa delantera (flequillo / parte superior) ---------- */
function PeloFrente({ estilo, c }) {
  const sombra = oscurecer(c, 0.2);
  switch (estilo) {
    case 'corto':
      return (
        <g>
          <path d="M28 46 C26 27 38 19 50 19 C63 19 74 27 72 46 C68 37 61 31 52 31 C42 31 34 36 28 46 Z" fill={c} />
          <path d="M44 22 C48 26 54 27 60 25" stroke={sombra} strokeWidth="1.6" fill="none" strokeLinecap="round" />
        </g>
      );
    case 'puntas':
      return <path d="M28 46 C26 34 30 26 34 22 L38 26 L41 17 L46 24 L50 14 L54 23 L60 16 L62 25 L67 21 C71 27 74 35 72 46 C66 36 58 32 50 32 C42 32 34 36 28 46 Z" fill={c} />;
    case 'lateral':
      return <path d="M28 47 C25 28 37 18 51 18 C64 18 75 27 72 44 C66 40 58 36 52 30 C48 36 38 41 28 47 Z" fill={c} />;
    case 'afro':
    case 'rizado':
      return (
        <g fill={c}>
          {[[34, 30], [43, 26], [52, 25], [61, 27], [68, 33]].map(([x, y]) => <circle key={x} cx={x} cy={y} r="7" />)}
        </g>
      );
    case 'largo':
    case 'ondulado':
    case 'trenza':
      return <path d="M28 44 C28 27 39 20 50 20 C61 20 72 27 72 44 C66 35 58 32 52 28 C47 35 38 39 28 44 Z" fill={c} />;
    case 'bob':
      return <path d="M27 48 C26 28 38 20 50 20 C62 20 74 28 73 48 C70 38 66 34 60 33 L40 33 C34 34 30 38 27 48 Z" fill={c} />;
    case 'coletas':
      return (
        <g>
          <path d="M28 44 C28 27 39 20 50 20 C61 20 72 27 72 44 C68 36 60 33 50 33 C40 33 32 36 28 44 Z" fill={c} />
          <circle cx="27" cy="38" r="3" fill="#F06595" />
          <circle cx="73" cy="38" r="3" fill="#F06595" />
        </g>
      );
    case 'mono':
      return (
        <g>
          <path d="M28 45 C27 27 39 21 50 21 C61 21 73 27 72 45 C67 36 59 31 50 31 C41 31 33 36 28 45 Z" fill={c} />
          <rect x="44" y="23" width="12" height="4" rx="2" fill="#F06595" />
        </g>
      );
    default:
      return null;
  }
}

/* ---------- Accesorios ---------- */
function Accesorio({ tipo }) {
  switch (tipo) {
    case 'lazo':
      return (
        <g transform="translate(66 24) rotate(18)">
          <path d="M0 0 L-10 -7 L-10 7 Z M0 0 L10 -7 L10 7 Z" fill="#F06595" stroke="#C2255C" strokeWidth="1" strokeLinejoin="round" />
          <circle r="3" fill="#C2255C" />
        </g>
      );
    case 'flor':
      return (
        <g transform="translate(30 30)">
          {[0, 72, 144, 216, 288].map((a) => <circle key={a} cx={Math.cos((a * Math.PI) / 180) * 4.5} cy={Math.sin((a * Math.PI) / 180) * 4.5} r="3.6" fill="#FFD43B" />)}
          <circle r="3" fill="#F76707" />
        </g>
      );
    case 'diadema':
      return <path d="M29 36 C34 24 66 24 71 36" stroke="#BE4BDB" strokeWidth="4" fill="none" strokeLinecap="round" />;
    case 'lentes':
      return (
        <g stroke="#1F2937" strokeWidth="1.8" fill="rgb(255 255 255 / 0.25)">
          <circle cx="41" cy="48" r="6.5" />
          <circle cx="59" cy="48" r="6.5" />
          <path d="M47.5 48 h5" fill="none" />
        </g>
      );
    case 'gorra':
      return (
        <g>
          <path d="M27 40 C27 24 38 17 50 17 C62 17 73 24 73 40 Z" fill="#1C7ED6" />
          <path d="M50 40 L84 40 C84 44 78 46 70 45 L50 44 Z" fill="#1864AB" />
          <circle cx="50" cy="18" r="2.5" fill="#1864AB" />
        </g>
      );
    case 'audifonos':
      return (
        <g>
          <path d="M26 48 C24 22 76 22 74 48" stroke="#343A40" strokeWidth="4" fill="none" strokeLinecap="round" />
          <rect x="21" y="44" width="9" height="14" rx="4" fill="#12B886" />
          <rect x="70" y="44" width="9" height="14" rx="4" fill="#12B886" />
        </g>
      );
    case 'corona':
      return (
        <g>
          <path d="M34 26 L36 12 L43 20 L50 9 L57 20 L64 12 L66 26 Z" fill="#FCC419" stroke="#E67700" strokeWidth="1.2" strokeLinejoin="round" />
          <circle cx="50" cy="20" r="2.2" fill="#E64980" />
          <circle cx="40" cy="22" r="1.6" fill="#4DABF7" />
          <circle cx="60" cy="22" r="1.6" fill="#4DABF7" />
        </g>
      );
    case 'astronauta':
      return (
        <g>
          <circle cx="50" cy="46" r="31" fill="rgb(165 216 255 / 0.18)" stroke="#E9ECEF" strokeWidth="5" />
          <path d="M30 32 C34 25 40 22 46 21" stroke="#FFFFFF" strokeWidth="3" fill="none" strokeLinecap="round" opacity="0.8" />
        </g>
      );
    case 'antifaz':
      return <path d="M30 46 C34 40 46 41 50 45 C54 41 66 40 70 46 C68 53 58 54 50 50 C42 54 32 53 30 46 Z" fill="#E03131" />;
    default:
      return null;
  }
}

/** Dibujo del personaje. Se muestra dentro del círculo de color del Avatar. */
export default function AvatarPersonaje({ p }) {
  const piel = PIELES[p.piel] || PIELES.media;
  const pelo = PELOS[p.pelo] || PELOS.castano;
  const ropa = p.ropa || '#4C6EF5';
  const sombraPiel = oscurecer(piel, 0.12);
  const ojos = p.acc === 'antifaz' ? '#FFFFFF' : '#1F2937';
  return (
    <svg viewBox="9 7 82 82" className="absolute inset-0 size-full" aria-hidden="true">
      <PeloAtras estilo={p.peinado} c={pelo} />
      {/* cuerpo */}
      <path d="M16 102 C16 82 31 73 50 73 C69 73 84 82 84 102 Z" fill={ropa} />
      <path d="M40 74 C44 80 56 80 60 74" fill="none" stroke={oscurecer(ropa, 0.25)} strokeWidth="2.5" strokeLinecap="round" />
      <rect x="44" y="62" width="12" height="13" rx="5" fill={sombraPiel} />
      {/* cabeza */}
      <circle cx="29.5" cy="49" r="4.5" fill={sombraPiel} />
      <circle cx="70.5" cy="49" r="4.5" fill={sombraPiel} />
      <ellipse cx="50" cy="47" rx="21" ry="22.5" fill={piel} />
      {/* cara */}
      <path d="M38 41.5 q3 -2.4 6 0 M56 41.5 q3 -2.4 6 0" stroke={oscurecer(pelo, 0.1)} strokeWidth="1.8" fill="none" strokeLinecap="round" />
      <Accesorio tipo={p.acc === 'antifaz' ? 'antifaz' : null} />
      <ellipse cx="41" cy="48.5" rx="2.6" ry="3.3" fill={ojos} />
      <ellipse cx="59" cy="48.5" rx="2.6" ry="3.3" fill={ojos} />
      {p.acc !== 'antifaz' && (
        <>
          <circle cx="42" cy="47.3" r="0.9" fill="#FFFFFF" />
          <circle cx="60" cy="47.3" r="0.9" fill="#FFFFFF" />
        </>
      )}
      {p.pestanas && <path d="M37.6 46 l-1.6 -1.4 M62.4 46 l1.6 -1.4" stroke="#1F2937" strokeWidth="1.3" strokeLinecap="round" />}
      <circle cx="35.5" cy="55.5" r="3.6" fill="#FF8787" opacity="0.35" />
      <circle cx="64.5" cy="55.5" r="3.6" fill="#FF8787" opacity="0.35" />
      <path d="M44 56.5 Q50 62.5 56 56.5 Q50 59 44 56.5 Z" fill="#C92A2A" stroke="#C92A2A" strokeWidth="1.4" strokeLinejoin="round" />
      <PeloFrente estilo={p.peinado} c={pelo} />
      {p.acc !== 'antifaz' && <Accesorio tipo={p.acc} />}
    </svg>
  );
}
