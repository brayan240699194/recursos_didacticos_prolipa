// Puerto: salas en tiempo real de los juegos en pareja.
// Lo implementa adaptadores/firebase/salas.js (Firestore). Las pantallas lo usan a través de
// aplicacion/salas.js, así que cambiar de servicio solo toca el adaptador y esa línea.
//
// Contrato (todas asíncronas salvo idJugador):
//  idJugador()                                  → id anónimo y estable de este dispositivo
//  crearSala(perfil, juego, contenido)          → código de 5 letras
//  unirseSala(codigo, perfil)                   → 'j1' | 'j2'
//  observarSala(codigo, cb, onError)            → función para dejar de escuchar
//  actualizarJugador(codigo, rol, cambios)      → avance de un jugador
//  actualizarTablero(codigo, tabla, turno?)     → estado compartido (juegos por turnos)
//  jugarTablero(codigo, cambio)                 → cambio atómico del tablero (transacción)
//  empezarDuelo(codigo) · revancha(codigo, sala, contenido) · salirSala(codigo, rol)

/** Funciones que todo adaptador de salas debe exportar (lo comprueba tests/arquitectura.test.mjs). */
export const FUNCIONES_SALAS = ['idJugador', 'crearSala', 'unirseSala', 'observarSala', 'actualizarJugador', 'actualizarTablero', 'jugarTablero', 'empezarDuelo', 'revancha', 'salirSala'];
