// Salas en tiempo real de los juegos en pareja (puerto: puertos/salas.js).
// Hoy las da Firestore; para usar otro servicio basta con cambiar el adaptador de la primera línea.
// Las salas de práctica (vista previa del docente, código «PRUEBA-…») viven en memoria: las tres
// operaciones de juego se desvían a ellas según el código, así los juegos funcionan igual en las dos.
import * as remoto from '../adaptadores/firebase/salas.js';
import * as prueba from '../adaptadores/local/salasPrueba.js';

export * from '../adaptadores/firebase/salas.js';
export { cerrarSalaPrueba, crearSalaPrueba, esSalaPrueba, observarSalaPrueba, reiniciarSalaPrueba } from '../adaptadores/local/salasPrueba.js';

const destino = (codigo) => (prueba.esSalaPrueba(codigo) ? prueba : remoto);

export const actualizarJugador = (codigo, ...resto) => destino(codigo).actualizarJugador(codigo, ...resto);
export const actualizarTablero = (codigo, ...resto) => destino(codigo).actualizarTablero(codigo, ...resto);
export const jugarTablero = (codigo, ...resto) => destino(codigo).jugarTablero(codigo, ...resto);
