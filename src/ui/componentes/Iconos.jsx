import {
  BookOpen, BookOpenText, Bot, Brain, FlaskConical, Hand, HeartHandshake, Languages, Leaf, PiggyBank,
  Puzzle, ShieldCheck, SpellCheck, Mic, Headphones, ListChecks, Shapes, Blocks, Microscope, Wind,
  LayoutGrid, Layers, Coins, GraduationCap, PartyPopper, CloudRain, Grid3x3, Cable, Rocket, Hand as Mano, ListOrdered, Calculator, Sigma, Landmark,
} from 'lucide-react';
import distintivo from '../../assets/prolipa-distintivo.png';
import distintivoSm from '../../assets/prolipa-distintivo-sm.png';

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
  mixta: Shapes,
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
  robot: Bot,
  simulador: Microscope,
  senas: Hand,
  patron: Shapes,
  memoria: Layers,
  respiracion: Wind,
  dictado: SpellCheck,
  'completar-letra': SpellCheck,
  monedas: Coins,
  globos: PartyPopper,
  atrapar: CloudRain,
  'sopa-letras': Grid3x3,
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
 * Distintivo de Prolipa (logo circular sobre negro, se ve igual en tema claro y oscuro).
 * Va en cada vista, juego y plantilla como marca de la editorial.
 */
export function Distintivo({ className = 'size-9', alt = 'Prolipa · Vanguardia en educación' }) {
  return (
    <img
      src={className.includes('size-1') || className.includes('size-2') ? distintivo : distintivoSm}
      alt={alt}
      draggable="false"
      className={`shrink-0 rounded-full bg-black shadow-tarjeta ring-2 ring-white/90 dark:ring-white/20 ${className}`}
    />
  );
}

/**
 * Logotipo institucional de Editorial Prolipa.
 * - por defecto: distintivo grande + nombre del recurso debajo.
 * - compacto: solo el distintivo, pequeño (encabezados).
 * - `sobreColor`: sobre fondos de color de marca el rótulo va en blanco.
 */
export function Logo({ compacto = false, sobreColor = false, className = '' }) {
  if (compacto) return <Distintivo className={`size-9 ${className}`} />;
  return (
    <span className={`flex flex-col items-center gap-2 ${className}`}>
      <Distintivo className="size-28" />
      <span className={`text-[11px] font-bold tracking-[0.18em] uppercase ${sobreColor ? 'text-white/85' : 'text-marca-600'}`}>Recursos didácticos</span>
    </span>
  );
}

/** Color con transparencia a partir del color hexadecimal de la materia (para fondos suaves). */
export const tinte = (hex, alfa = 0.12) => {
  const n = parseInt((hex || '#6366f1').slice(1), 16);
  return `rgb(${(n >> 16) & 255} ${(n >> 8) & 255} ${n & 255} / ${alfa})`;
};
