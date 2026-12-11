-- Reporte de juegos para el docente: un registro por cada juego que termina un estudiante con cuenta Prolipa.
-- Idempotente: se puede ejecutar varias veces. Aplicar con:  node scripts/bd-migrar.mjs
-- puntaje_max (1 a 10) lo fija el docente al crear el juego; puntaje es lo que obtuvo el estudiante.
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
