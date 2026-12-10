// Mapa de Europa: 39 países (sin los microestados, salvo Malta y Luxemburgo). Rusia se muestra solo hasta los 45° E.
import { crearMapaPaises } from '../mapaPaisesLogica.js';

const paises = [
  { id: 'ISL', nombre: 'Islandia', capital: 'Reikiavik', subregion: 'norte' },
  { id: 'NOR', nombre: 'Noruega', capital: 'Oslo', subregion: 'norte' },
  { id: 'SWE', nombre: 'Suecia', capital: 'Estocolmo', subregion: 'norte' },
  { id: 'FIN', nombre: 'Finlandia', capital: 'Helsinki', subregion: 'norte' },
  { id: 'DNK', nombre: 'Dinamarca', capital: 'Copenhague', subregion: 'norte' },
  { id: 'EST', nombre: 'Estonia', capital: 'Tallin', subregion: 'norte' },
  { id: 'LVA', nombre: 'Letonia', capital: 'Riga', subregion: 'norte' },
  { id: 'LTU', nombre: 'Lituania', capital: 'Vilna', subregion: 'norte' },
  { id: 'IRL', nombre: 'Irlanda', capital: 'Dublín', subregion: 'norte' },
  { id: 'GBR', nombre: 'Reino Unido', capital: 'Londres', subregion: 'norte' },
  { id: 'FRA', nombre: 'Francia', capital: 'París', subregion: 'occidental' },
  { id: 'DEU', nombre: 'Alemania', capital: 'Berlín', subregion: 'occidental' },
  { id: 'NLD', nombre: 'Países Bajos', capital: 'Ámsterdam', subregion: 'occidental' },
  { id: 'BEL', nombre: 'Bélgica', capital: 'Bruselas', subregion: 'occidental' },
  { id: 'LUX', nombre: 'Luxemburgo', capital: 'Luxemburgo', subregion: 'occidental' },
  { id: 'CHE', nombre: 'Suiza', capital: 'Berna', subregion: 'occidental' },
  { id: 'AUT', nombre: 'Austria', capital: 'Viena', subregion: 'occidental' },
  { id: 'ESP', nombre: 'España', capital: 'Madrid', subregion: 'sur' },
  { id: 'PRT', nombre: 'Portugal', capital: 'Lisboa', subregion: 'sur' },
  { id: 'ITA', nombre: 'Italia', capital: 'Roma', subregion: 'sur' },
  { id: 'GRC', nombre: 'Grecia', capital: 'Atenas', subregion: 'sur' },
  { id: 'ALB', nombre: 'Albania', capital: 'Tirana', subregion: 'sur' },
  { id: 'MKD', nombre: 'Macedonia del Norte', capital: 'Skopie', subregion: 'sur' },
  { id: 'SRB', nombre: 'Serbia', capital: 'Belgrado', subregion: 'sur' },
  { id: 'HRV', nombre: 'Croacia', capital: 'Zagreb', subregion: 'sur' },
  { id: 'BIH', nombre: 'Bosnia y Herzegovina', capital: 'Sarajevo', subregion: 'sur' },
  { id: 'SVN', nombre: 'Eslovenia', capital: 'Liubliana', subregion: 'sur' },
  { id: 'MNE', nombre: 'Montenegro', capital: 'Podgorica', subregion: 'sur' },
  { id: 'MLT', nombre: 'Malta', capital: 'La Valeta', subregion: 'sur' },
  { id: 'RUS', nombre: 'Rusia', capital: 'Moscú', subregion: 'este' },
  { id: 'UKR', nombre: 'Ucrania', capital: 'Kiev', subregion: 'este' },
  { id: 'BLR', nombre: 'Bielorrusia', capital: 'Minsk', subregion: 'este' },
  { id: 'POL', nombre: 'Polonia', capital: 'Varsovia', subregion: 'este' },
  { id: 'CZE', nombre: 'Chequia', capital: 'Praga', subregion: 'este' },
  { id: 'SVK', nombre: 'Eslovaquia', capital: 'Bratislava', subregion: 'este' },
  { id: 'HUN', nombre: 'Hungría', capital: 'Budapest', subregion: 'este' },
  { id: 'ROU', nombre: 'Rumania', capital: 'Bucarest', subregion: 'este' },
  { id: 'BGR', nombre: 'Bulgaria', capital: 'Sofía', subregion: 'este' },
  { id: 'MDA', nombre: 'Moldavia', capital: 'Chisináu', subregion: 'este' },
];
const FACIL = ['ESP', 'FRA', 'ITA', 'DEU', 'GBR', 'PRT', 'RUS', 'POL', 'GRC', 'SWE', 'NOR', 'UKR'];
const MEDIO = [...FACIL, 'IRL', 'NLD', 'BEL', 'CHE', 'AUT', 'FIN', 'DNK', 'ROU', 'HUN', 'BGR', 'CZE', 'BLR'];

export const EUROPA = {
  ...crearMapaPaises({
    continente: 'Europa',
    subregiones: { norte: 'Europa del Norte', occidental: 'Europa Occidental', sur: 'Europa del Sur', este: 'Europa del Este' },
    paises,
    niveles: { facil: FACIL, medio: MEDIO },
    nombresNivel: { facil: 'Fácil (12 países)', medio: 'Medio (24 países)', dificil: 'Difícil (los 39 países)' },
    pistaSubregion: 'Norte: cerca del mar frío. Occidental: el centro-oeste. Sur: las penínsulas del Mediterráneo. Este: hacia Rusia.',
  }),
  titulo: 'Mapa de Europa',
  instruccion: 'Ubica los países de Europa, descubre en qué parte están y aprende sus capitales.',
  etiqueta: 'Mapa de los países de Europa',
  color: '#1d4ed8',
};
export const problemasEuropa = EUROPA.problemas;
