// Registro único de los juegos en pareja: id → módulo. Lo usan la pantalla de juego (Pareja.jsx)
// y el panel del docente (PanelPareja.jsx). Un juego nuevo se agrega aquí, en AJUSTES_JUEGO
// (dominio/pareja/configPareja.js) y en la lista `juego in [...]` de firestore.rules.
import Apuesta from './Apuesta.jsx';
import Cohetes from './Cohetes.jsx';
import Cuerda from './Cuerda.jsx';
import Memoria from './Memoria.jsx';
import Pulsador from './Pulsador.jsx';
import Raya from './Raya.jsx';
import Territorios from './Territorios.jsx';

export const JUEGOS = { cohetes: Cohetes, cuerda: Cuerda, memoria: Memoria, raya: Raya, pulsador: Pulsador, apuesta: Apuesta, territorios: Territorios };
