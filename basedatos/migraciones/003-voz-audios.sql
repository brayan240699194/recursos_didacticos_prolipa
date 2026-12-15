-- Voz natural: audios generados una sola vez con la voz neuronal y reutilizados por todos.
-- Idempotente: se puede ejecutar varias veces. Aplicar con:  node scripts/bd-migrar.mjs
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
