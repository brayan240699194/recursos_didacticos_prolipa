import {
  BookOpen, BookOpenText, Bot, Brain, Cpu, FlaskConical, Hand, HeartHandshake, Languages, Leaf, PiggyBank,
  Puzzle, ShieldCheck, Sparkles, SpellCheck, Mic, Headphones, ListChecks, Shapes, Blocks, Microscope, Wind,
  LayoutGrid, Layers, Coins, GraduationCap, PartyPopper, CloudRain, Grid3x3, Cable, Rocket, Hand as Mano, ListOrdered, Calculator, Sigma, Landmark,
} from 'lucide-react';
import logoClaro from '../../assets/prolipa-logo-claro.png';
import logoOscuro from '../../assets/prolipa-logo-oscuro.png';

// Íconos vectoriales consistentes (Lucide). Se asignan por id de materia; si el equipo editorial
// crea una materia nueva sin ícono aquí, se muestra su "icono" (emoji) del JSON.
const POR_MATERIA = {
  comunicacion: BookOpenText,
  ortografia: SpellCheck,
  ingles: Languages,
  robotica: Bot,
  ciencia: FlaskConical,
  senas: Hand,
  finanzas: PiggyBank,
  emocional: HeartHandshake,
  pensamiento: Puzzle,
  ciudadania: ShieldCheck,
  ia: Brain,
  ecologia: Leaf,
  mixta: Sparkles,
  matematica: Sigma,
  sociales: Landmark,
};

const POR_ACTIVIDAD = {
  'lectura-karaoke': BookOpen,
  pronunciacion: Mic,
  escucha: Headphones,
  'opcion-multiple': ListChecks,
  clasificar: LayoutGrid,
  'ordenar-palabras': Blocks,
  'entrenar-ia': Cpu,
  robot: Bot,
  simulador: Microscope,
  senas: Hand,
  patron: Shapes,
  memoria: Layers,
  respiracion: Wind,
  dictado: SpellCheck,
  'completar-letra': SpellCheck,
  tildes: SpellCheck,
  monedas: Coins,
  globos: PartyPopper,
  atrapar: CloudRain,
  'sopa-letras': Grid3x3,
  'construir-palabra': Blocks,
  unir: Cable,
  carrera: Rocket,
  desliza: Mano,
  ordenar: ListOrdered,
  'calculo-rapido': Calculator,
};

export function IconoMateria({ materia, className = 'size-6', strokeWidth = 2.2 }) {
  const Icono = POR_MATERIA[materia?.id];
  if (Icono) return <Icono className={className} strokeWidth={strokeWidth} aria-hidden="true" />;
  return (
    <span className="leading-none" aria-hidden="true">
      {materia?.icono || '📘'}
    </span>
  );
}

export function IconoActividad({ tipo, className = 'size-4' }) {
  const Icono = POR_ACTIVIDAD[tipo] || GraduationCap;
  return <Icono className={className} strokeWidth={2.2} aria-hidden="true" />;
}

/**
 * Logotipo institucional de Editorial Prolipa.
 * - por defecto: logo completo + nombre del recurso debajo.
 * - compacto: solo el logo, pequeño (encabezado en celulares/tablets).
 */
/**
 * Logo de Prolipa con versión para cada tema.
 *  - Modo claro: logo original sobre tarjeta blanca.
 *  - Modo nocturno: versión con letras claras y barras azules más luminosas, sin caja.
 *  - `sobreColor`: sobre fondos de color de marca (p. ej. la bienvenida) siempre va en tarjeta blanca.
 */
export function Logo({ compacto = false, sobreColor = false, className = '' }) {
  const caja = sobreColor ? 'bg-[#ffffff] shadow-tarjeta' : 'bg-[#fff] shadow-tarjeta dark:bg-transparent dark:shadow-none';
  const Imagenes = ({ alt, clase }) => (
    <>
      <img src={logoClaro} alt={alt} className={`${clase} ${sobreColor ? '' : 'dark:hidden'}`} />
      {!sobreColor && <img src={logoOscuro} alt={alt} className={`${clase} hidden dark:block`} />}
    </>
  );
  if (compacto)
    return (
      <span className={`inline-flex items-center rounded-lg px-2 py-1 ${caja} ${className}`}>
        <Imagenes alt="Prolipa" clase="h-7 w-auto" />
      </span>
    );
  return (
    <span className={`flex flex-col items-center gap-2 ${className}`}>
      <span className={`block w-full rounded-xl px-3 py-2.5 ${caja} ${sobreColor ? '' : 'dark:px-1 dark:py-1'}`}>
        <Imagenes alt="Prolipa · Vanguardia en educación" clase="mx-auto h-auto w-full max-w-50" />
      </span>
      <span className={`text-[11px] font-bold tracking-[0.18em] uppercase ${sobreColor ? 'text-white/85' : 'text-marca-600'}`}>Recursos didácticos</span>
    </span>
  );
}

/** Color con transparencia a partir del color hexadecimal de la materia (para fondos suaves). */
export const tinte = (hex, alfa = 0.12) => {
  const n = parseInt((hex || '#6366f1').slice(1), 16);
  return `rgb(${(n >> 16) & 255} ${(n >> 8) & 255} ${n & 255} / ${alfa})`;
};
