import { Bone } from 'lucide-react';
import JuegoLamina from './Lamina.jsx';
import { ESQUELETO } from '../../dominio/juegos/laminas/esqueleto.js';

// El esqueleto: ubicar los huesos, saber para qué sirven y en qué parte del cuerpo están.
// { tipo: "esqueleto-huesos", titulo?, instruccion?, modo?: "mixto"|"ubicar"|"dato"|"grupo", nivel?: "facil"|"medio"|"dificil", rondas?: 3..15 }
// Motor común: games/Lamina.jsx + dominio/juegos/laminaLogica.js. El dibujo y los datos están en dominio/juegos/laminas/esqueleto.js.

const LAMINA = { ...ESQUELETO, icono: Bone };

export default function EsqueletoHuesos({ actividad, onComplete }) {
  return <JuegoLamina lamina={LAMINA} actividad={actividad} onComplete={onComplete} />;
}
