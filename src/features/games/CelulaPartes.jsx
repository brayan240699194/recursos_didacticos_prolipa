import { Microscope } from 'lucide-react';
import JuegoLamina from './Lamina.jsx';
import { CELULA } from '../../dominio/juegos/laminas/celula.js';

// La célula: ubicar sus partes y saber para qué sirve cada una.
// { tipo: "celula-partes", titulo?, instruccion?, modo?: "mixto"|"ubicar"|"dato", nivel?: "facil"|"medio"|"dificil", rondas?: 3..15 }
// Motor común: games/Lamina.jsx + dominio/juegos/laminaLogica.js. El dibujo y los datos están en dominio/juegos/laminas/celula.js.

const LAMINA = { ...CELULA, icono: Microscope };

export default function CelulaPartes({ actividad, onComplete }) {
  return <JuegoLamina lamina={LAMINA} actividad={actividad} onComplete={onComplete} />;
}
