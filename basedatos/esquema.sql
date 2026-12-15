-- Esquema de «innovacion_prolipa» (MariaDB 10.6), normalizado (3FN).
-- Banco de contenido pedagógico tomado del sistema Prolipa (local_prolipa) + usuarios provisionales
-- de la app Recursos didácticos.
--   Catálogos: roles, grados, materias, series, tipos_pregunta, tipos_juego, instituciones
--   Contenido: libros → temas → preguntas → opciones · juegos → juego_elementos → juego_opciones
--   Personas:  usuarios · cursos (institución + grado + paralelo + periodo) · curso_usuarios · curso_materias · progresos
-- Cada fila importada conserva su id de origen («id_origen») para reimportar sin duplicar.
-- Este script BORRA y vuelve a crear todas las tablas.

SET NAMES utf8mb4;
SET FOREIGN_KEY_CHECKS = 0;
DROP TABLE IF EXISTS voz_audios, reportes_juego, importaciones, intentos_acceso, progresos, curso_materias, curso_usuarios, cursos, usuarios, instituciones, roles,
  juego_opciones, juego_elementos, juego_temas, juegos, tipos_juego,
  opciones, preguntas, tipos_pregunta, temas, libros, series, materias, grados;
SET FOREIGN_KEY_CHECKS = 1;

-- ================= Catálogos =================

CREATE TABLE grados (
  id              VARCHAR(8)  NOT NULL PRIMARY KEY,           -- 'g1' … 'bgu3' (ids de la app)
  numero          TINYINT     NOT NULL UNIQUE,                 -- 1 … 13
  nombre          VARCHAR(40) NOT NULL,
  etapa           ENUM('elemental','media','superior','bgu') NOT NULL,
  id_nivel_origen INT         NULL UNIQUE                      -- nivel.idnivel en Prolipa
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE materias (
  id      VARCHAR(32) NOT NULL PRIMARY KEY,                    -- materias[].id de la app
  nombre  VARCHAR(80) NOT NULL UNIQUE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE series (
  id      SMALLINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  nombre  VARCHAR(100) NOT NULL UNIQUE                         -- «Sinapsis», «Manantial»…
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE tipos_pregunta (
  id         TINYINT UNSIGNED NOT NULL PRIMARY KEY,            -- = tipos_preguntas.id_tipo_pregunta
  codigo     VARCHAR(16) NOT NULL UNIQUE,                       -- 'simple','multiple','vf','cerrada','abierta'
  nombre     VARCHAR(40) NOT NULL,
  para_juego TINYINT(1)  NOT NULL DEFAULT 0                     -- 1 si la app puede jugarla
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE tipos_juego (
  id      TINYINT UNSIGNED NOT NULL PRIMARY KEY,               -- = j_tipos_juegos.id_tipo_juego
  codigo  VARCHAR(20) NOT NULL UNIQUE,
  nombre  VARCHAR(40) NOT NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE roles (
  id      TINYINT UNSIGNED NOT NULL PRIMARY KEY,
  codigo  VARCHAR(16) NOT NULL UNIQUE,                         -- 'estudiante','docente','admin'
  nombre  VARCHAR(40) NOT NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE instituciones (
  id      INT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  nombre  VARCHAR(200) NOT NULL,
  ciudad  VARCHAR(80)  NULL,
  UNIQUE KEY uq_institucion (nombre, ciudad)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ================= Contenido =================

CREATE TABLE libros (
  id          INT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  id_origen   INT          NOT NULL UNIQUE,                    -- asignatura.idasignatura
  nombre      VARCHAR(200) NOT NULL,
  serie_id    SMALLINT UNSIGNED NULL,
  grado_id    VARCHAR(8)   NULL,
  materia_id  VARCHAR(32)  NULL,
  activo      TINYINT(1)   NOT NULL DEFAULT 1,
  KEY ix_libros_grado_materia (grado_id, materia_id),
  CONSTRAINT fk_libros_serie   FOREIGN KEY (serie_id)   REFERENCES series(id)   ON DELETE SET NULL,
  CONSTRAINT fk_libros_grado   FOREIGN KEY (grado_id)   REFERENCES grados(id)   ON UPDATE CASCADE ON DELETE SET NULL,
  CONSTRAINT fk_libros_materia FOREIGN KEY (materia_id) REFERENCES materias(id) ON UPDATE CASCADE ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE temas (
  id         INT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  id_origen  INT          NOT NULL UNIQUE,                     -- temas.id
  libro_id   INT UNSIGNED NOT NULL,
  unidad     TINYINT      NULL,
  nombre     VARCHAR(350) NOT NULL,
  KEY ix_temas_libro (libro_id, unidad),
  CONSTRAINT fk_temas_libro FOREIGN KEY (libro_id) REFERENCES libros(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- estado: 'apta' (lista para jugar), 'revisar' (motivo en observacion) o 'descartada'.
CREATE TABLE preguntas (
  id           INT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  id_origen    INT          NOT NULL UNIQUE,                   -- preguntas.id
  tema_id      INT UNSIGNED NOT NULL,
  tipo_id      TINYINT UNSIGNED NOT NULL,
  enunciado    TEXT         NOT NULL,
  imagen       VARCHAR(350) NULL,
  explicacion  TEXT         NULL,
  estado       ENUM('apta','revisar','descartada') NOT NULL DEFAULT 'revisar',
  observacion  VARCHAR(200) NULL,
  KEY ix_preguntas_tema (tema_id, estado),
  CONSTRAINT fk_preguntas_tema FOREIGN KEY (tema_id) REFERENCES temas(id) ON DELETE CASCADE,
  CONSTRAINT fk_preguntas_tipo FOREIGN KEY (tipo_id) REFERENCES tipos_pregunta(id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE opciones (
  id           INT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  id_origen    INT          NOT NULL UNIQUE,                   -- opciones_preguntas.id_opcion_pregunta
  pregunta_id  INT UNSIGNED NOT NULL,
  orden        TINYINT      NOT NULL DEFAULT 0,
  texto        VARCHAR(350) NOT NULL,                          -- sin el prefijo «A)»
  imagen       VARCHAR(250) NULL,
  correcta     TINYINT(1)   NOT NULL DEFAULT 0,
  KEY ix_opciones_pregunta (pregunta_id, orden),
  CONSTRAINT fk_opciones_pregunta FOREIGN KEY (pregunta_id) REFERENCES preguntas(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE juegos (
  id            INT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  id_origen     INT          NOT NULL UNIQUE,                  -- j_juegos.id_juego
  tipo_id       TINYINT UNSIGNED NOT NULL,
  grado_id      VARCHAR(8)   NULL,
  nombre        VARCHAR(250) NOT NULL,
  descripcion   VARCHAR(450) NULL,
  consigna      VARCHAR(450) NULL,
  destrezas     TEXT         NULL,
  imagen        VARCHAR(300) NULL,
  estado        ENUM('apto','revisar','descartado') NOT NULL DEFAULT 'revisar',
  KEY ix_juegos_tipo_grado (tipo_id, grado_id),
  CONSTRAINT fk_juegos_tipo  FOREIGN KEY (tipo_id)  REFERENCES tipos_juego(id),
  CONSTRAINT fk_juegos_grado FOREIGN KEY (grado_id) REFERENCES grados(id) ON UPDATE CASCADE ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE juego_temas (
  juego_id  INT UNSIGNED NOT NULL,
  tema_id   INT UNSIGNED NOT NULL,
  PRIMARY KEY (juego_id, tema_id),
  KEY ix_juego_temas_tema (tema_id),
  CONSTRAINT fk_jt_juego FOREIGN KEY (juego_id) REFERENCES juegos(id) ON DELETE CASCADE,
  CONSTRAINT fk_jt_tema  FOREIGN KEY (tema_id)  REFERENCES temas(id)  ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE juego_elementos (
  id          INT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  id_origen   INT          NOT NULL UNIQUE,                    -- j_contenido_juegos.id_contenido_juego
  juego_id    INT UNSIGNED NOT NULL,
  orden       SMALLINT     NOT NULL DEFAULT 0,
  pregunta    VARCHAR(350) NULL,
  respuesta   VARCHAR(200) NULL,
  descripcion VARCHAR(450) NULL,
  imagen      VARCHAR(350) NULL,
  KEY ix_elementos_juego (juego_id, orden),
  CONSTRAINT fk_elementos_juego FOREIGN KEY (juego_id) REFERENCES juegos(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE juego_opciones (
  id           INT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  id_origen    INT          NOT NULL UNIQUE,                   -- j_opciones_contenidos.id_opcion_contenido
  elemento_id  INT UNSIGNED NOT NULL,
  texto        VARCHAR(350) NOT NULL,
  imagen       VARCHAR(300) NULL,
  correcta     TINYINT(1)   NOT NULL DEFAULT 0,
  KEY ix_jopciones_elemento (elemento_id),
  CONSTRAINT fk_jopciones_elemento FOREIGN KEY (elemento_id) REFERENCES juego_elementos(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ================= Personas (PROVISIONAL: solo datos de prueba) =================

-- clave_hash: bcrypt ($2a$/$2b$, 60 caracteres). Nunca texto plano.
CREATE TABLE usuarios (
  id              INT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  usuario         VARCHAR(40)  NOT NULL UNIQUE,                -- nombre de acceso
  clave_hash      CHAR(60)     NOT NULL,
  nombres         VARCHAR(100) NOT NULL,
  apellidos       VARCHAR(100) NOT NULL,
  email           VARCHAR(120) NULL UNIQUE,
  rol_id          TINYINT UNSIGNED NOT NULL,
  institucion_id  INT UNSIGNED NULL,
  avatar          VARCHAR(9)   NULL,                           -- color '#rrggbb'
  emoji           VARCHAR(16)  NULL,
  activo          TINYINT(1)   NOT NULL DEFAULT 1,
  creado          TIMESTAMP    NOT NULL DEFAULT CURRENT_TIMESTAMP,
  ultimo_ingreso  DATETIME     NULL,
  KEY ix_usuarios_rol (rol_id),
  CONSTRAINT fk_usuarios_rol         FOREIGN KEY (rol_id)         REFERENCES roles(id),
  CONSTRAINT fk_usuarios_institucion FOREIGN KEY (institucion_id) REFERENCES instituciones(id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Un curso = institución + grado + paralelo + periodo. El grado del estudiante sale de aquí.
CREATE TABLE cursos (
  id              INT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  institucion_id  INT UNSIGNED NOT NULL,
  grado_id        VARCHAR(8)   NOT NULL,
  paralelo        VARCHAR(4)   NOT NULL DEFAULT 'A',
  periodo         VARCHAR(9)   NOT NULL,                       -- '2026-2027'
  UNIQUE KEY uq_curso (institucion_id, grado_id, paralelo, periodo),
  CONSTRAINT fk_cursos_institucion FOREIGN KEY (institucion_id) REFERENCES instituciones(id) ON DELETE CASCADE,
  CONSTRAINT fk_cursos_grado       FOREIGN KEY (grado_id)       REFERENCES grados(id) ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Estudiantes y docentes de cada curso. El rol de la persona está en usuarios.rol_id.
CREATE TABLE curso_usuarios (
  curso_id    INT UNSIGNED NOT NULL,
  usuario_id  INT UNSIGNED NOT NULL,
  PRIMARY KEY (curso_id, usuario_id),
  KEY ix_cu_usuario (usuario_id),
  CONSTRAINT fk_cu_curso   FOREIGN KEY (curso_id)   REFERENCES cursos(id)   ON DELETE CASCADE,
  CONSTRAINT fk_cu_usuario FOREIGN KEY (usuario_id) REFERENCES usuarios(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Asignaturas que el docente asignó a cada curso (panel «Mis cursos»). Sin filas = el curso ve todas.
-- materia_id es el id de la asignatura en la app (materias[].id); no lleva clave foránea porque el
-- panel puede crear asignaturas nuevas que no están en la tabla «materias».
CREATE TABLE IF NOT EXISTS curso_materias (
  curso_id    INT UNSIGNED NOT NULL,
  materia_id  VARCHAR(32)  NOT NULL,
  asignado    TIMESTAMP    NOT NULL DEFAULT CURRENT_TIMESTAMP,
  asignado_por INT UNSIGNED NULL,
  PRIMARY KEY (curso_id, materia_id),
  CONSTRAINT fk_cm_curso   FOREIGN KEY (curso_id)     REFERENCES cursos(id)   ON DELETE CASCADE,
  CONSTRAINT fk_cm_usuario FOREIGN KEY (asignado_por) REFERENCES usuarios(id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Progreso del estudiante en la app (el mismo objeto que guarda localStorage «aa:progreso:<id>»).
CREATE TABLE progresos (
  usuario_id   INT UNSIGNED NOT NULL PRIMARY KEY,
  datos        LONGTEXT     NOT NULL CHECK (JSON_VALID(datos)),
  actualizado  DATETIME(3)  NOT NULL,                          -- marca del cliente: gana la más reciente
  CONSTRAINT fk_progresos_usuario FOREIGN KEY (usuario_id) REFERENCES usuarios(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Reporte de juegos para el docente (un registro por juego terminado; ver migración 002).
-- id_cliente evita duplicados cuando la app reintenta el envío tras perder la conexión.
CREATE TABLE IF NOT EXISTS reportes_juego (
  id              BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  usuario_id      INT UNSIGNED  NOT NULL,
  curso_id        INT UNSIGNED  NULL,
  id_cliente      VARCHAR(40)   NOT NULL,
  leccion_id      VARCHAR(64)   NOT NULL,
  leccion_titulo  VARCHAR(160)  NOT NULL DEFAULT '',
  actividad_indice SMALLINT UNSIGNED NOT NULL DEFAULT 0,
  actividad_tipo  VARCHAR(40)   NOT NULL DEFAULT '',
  actividad_titulo VARCHAR(160) NOT NULL DEFAULT '',
  materia_id      VARCHAR(32)   NOT NULL DEFAULT '',
  materia_nombre  VARCHAR(100)  NOT NULL DEFAULT '',
  grado_id        VARCHAR(8)    NOT NULL DEFAULT '',
  inicio          DATETIME(3)   NOT NULL,
  fin             DATETIME(3)   NOT NULL,
  segundos        INT UNSIGNED  NOT NULL DEFAULT 0,
  aciertos        SMALLINT UNSIGNED NOT NULL DEFAULT 0,
  total           SMALLINT UNSIGNED NOT NULL DEFAULT 0,
  puntaje_max     DECIMAL(3,1)  NOT NULL DEFAULT 10.0,
  puntaje         DECIMAL(3,1)  NOT NULL DEFAULT 0.0,
  practica        TINYINT(1)    NOT NULL DEFAULT 0,
  creado          TIMESTAMP     NOT NULL DEFAULT CURRENT_TIMESTAMP,
  UNIQUE KEY uq_rj_cliente (usuario_id, id_cliente),
  KEY ix_rj_curso_fin (curso_id, fin),
  CONSTRAINT fk_rj_usuario FOREIGN KEY (usuario_id) REFERENCES usuarios(id) ON DELETE CASCADE,
  CONSTRAINT fk_rj_curso   FOREIGN KEY (curso_id)   REFERENCES cursos(id)   ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Límite de intentos de inicio de sesión (servidor/limite.js). clave = 'u:<usuario>' o 'ip:<ip>'.
-- Voz natural: audios generados una sola vez con la voz neuronal y reutilizados por todos.
-- huella = SHA-256 de «voz|tono|texto» (ver src/dominio/voz/vozNatural.js); caracteres sirve para
-- no pasar del límite gratuito mensual del servicio de voz.
CREATE TABLE IF NOT EXISTS voz_audios (
  huella      CHAR(64)          NOT NULL PRIMARY KEY,
  voz         VARCHAR(60)       NOT NULL,
  caracteres  INT UNSIGNED      NOT NULL DEFAULT 0,
  audio       MEDIUMBLOB        NOT NULL,
  creado      TIMESTAMP         NOT NULL DEFAULT CURRENT_TIMESTAMP,
  KEY ix_va_creado (creado)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE intentos_acceso (
  clave            VARCHAR(80) NOT NULL PRIMARY KEY,
  fallos           SMALLINT UNSIGNED NOT NULL DEFAULT 0,
  primer_fallo     DATETIME(3) NOT NULL,
  bloqueado_hasta  DATETIME(3) NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE importaciones (
  id      INT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  inicio  DATETIME     NOT NULL,
  fin     DATETIME     NULL,
  tabla   VARCHAR(40)  NOT NULL,
  filas   INT          NOT NULL DEFAULT 0,
  nota    VARCHAR(250) NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ================= Datos fijos =================

INSERT INTO grados (id, numero, nombre, etapa, id_nivel_origen) VALUES
  ('g1',1,'1.º de Básica','elemental',4), ('g2',2,'2.º de Básica','elemental',5),
  ('g3',3,'3.º de Básica','elemental',6), ('g4',4,'4.º de Básica','elemental',7),
  ('g5',5,'5.º de Básica','media',8),     ('g6',6,'6.º de Básica','media',9),
  ('g7',7,'7.º de Básica','media',11),    ('g8',8,'8.º de Básica','superior',15),
  ('g9',9,'9.º de Básica','superior',16), ('g10',10,'10.º de Básica','superior',17),
  ('bgu1',11,'1.º de Bachillerato','bgu',20), ('bgu2',12,'2.º de Bachillerato','bgu',21),
  ('bgu3',13,'3.º de Bachillerato','bgu',22);

INSERT INTO materias (id, nombre) VALUES
  ('comunicacion','Lengua y Literatura'), ('ortografia','Ortografía'), ('matematica','Matemática'),
  ('pensamiento','Desarrollo del pensamiento'), ('ciencia','Ciencias Naturales'), ('ecologia','Ecología'),
  ('fisica','Física'), ('quimica','Química'), ('biologia','Biología'), ('sociales','Estudios Sociales'),
  ('historia','Historia'), ('civica','Educación para la Ciudadanía'), ('filosofia','Filosofía'),
  ('ingles','Inglés'), ('robotica','Lógica y Robótica'), ('ia','Inteligencia artificial'),
  ('ciudadania','Ciudadanía digital'), ('programacion','Programación'), ('senas','Lengua de señas'),
  ('emocional','Inteligencia emocional'), ('finanzas','Educación financiera'),
  ('emprendimiento','Emprendimiento y Gestión'), ('mixta','Aventura integrada'),
  ('arte','Educación Cultural y Artística');

INSERT INTO tipos_pregunta (id, codigo, nombre, para_juego) VALUES
  (1,'multiple','Opción múltiple',0), (2,'cerrada','Respuesta cerrada',0), (3,'vf','Verdadero o falso',1),
  (5,'simple','Selección simple',1), (6,'abierta','Respuesta abierta',0);

INSERT INTO tipos_juego (id, codigo, nombre) VALUES
  (1,'ponchado','Ponchado'), (2,'sopa-letras','Sopa de letras'), (3,'adivinanzas','Adivinanzas'),
  (4,'millonario','Millonario'), (6,'rompecabezas','Rompecabezas');

INSERT INTO roles (id, codigo, nombre) VALUES
  (1,'estudiante','Estudiante'), (2,'docente','Docente'), (3,'admin','Administrador');
