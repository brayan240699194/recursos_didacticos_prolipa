import { Orbit } from 'lucide-react';
import JuegoLamina from './Lamina.jsx';
import { SOLAR } from '../../dominio/juegos/laminas/solar.js';

// Sistema solar: ubicar el Sol y los planetas, conocer sus datos y su tipo.
// { tipo: "sistema-solar", titulo?, instruccion?, modo?: "mixto"|"ubicar"|"dato"|"grupo", nivel?: "facil"|"medio"|"dificil", rondas?: 3..15 }
// Motor común: games/Lamina.jsx + dominio/juegos/laminaLogica.js. El dibujo y los datos están en dominio/juegos/laminas/solar.js.

const LAMINA = { ...SOLAR, icono: Orbit };

export default function SistemaSolar({ actividad, onComplete }) {
  return <JuegoLamina lamina={LAMINA} actividad={actividad} onComplete={onComplete} />;
}
