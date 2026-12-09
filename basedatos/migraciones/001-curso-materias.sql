-- Asignaturas por curso (panel «Mis cursos» del docente). Idempotente: se puede ejecutar varias veces.
-- Aplicar con:  node scripts/bd-migrar.mjs
CREATE TABLE IF NOT EXISTS curso_materias (
  curso_id    INT UNSIGNED NOT NULL,
  materia_id  VARCHAR(32)  NOT NULL,
  asignado    TIMESTAMP    NOT NULL DEFAULT CURRENT_TIMESTAMP,
  asignado_por INT UNSIGNED NULL,
  PRIMARY KEY (curso_id, materia_id),
  CONSTRAINT fk_cm_curso   FOREIGN KEY (curso_id)     REFERENCES cursos(id)   ON DELETE CASCADE,
  CONSTRAINT fk_cm_usuario FOREIGN KEY (asignado_por) REFERENCES usuarios(id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
