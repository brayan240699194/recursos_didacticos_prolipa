import { Sprout } from 'lucide-react';
import JuegoLamina from './Lamina.jsx';
import { PLANTA } from '../../dominio/juegos/laminas/planta.js';

// La planta: ubicar sus partes, saber para qué sirven y si están sobre o bajo la tierra.
// { tipo: "planta-partes", titulo?, instruccion?, modo?: "mixto"|"ubicar"|"dato"|"grupo", nivel?: "facil"|"medio"|"dificil", rondas?: 3..15 }
// Motor común: games/Lamina.jsx + dominio/juegos/laminaLogica.js. El dibujo y los datos están en dominio/juegos/laminas/planta.js.

const LAMINA = { ...PLANTA, icono: Sprout };

export default function PlantaPartes({ actividad, onComplete }) {
  return <JuegoLamina lamina={LAMINA} actividad={actividad} onComplete={onComplete} />;
}
