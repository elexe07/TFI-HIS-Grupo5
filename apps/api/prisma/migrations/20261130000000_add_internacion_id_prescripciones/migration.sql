-- Migración: add_internacion_id_prescripciones
-- La columna ya estaba en schema.prisma, pero faltaba la migración: en una base creada con
-- `migrate deploy`, leer una historia clínica respondía 500.
-- IF NOT EXISTS: en algunas bases locales la columna pudo agregarse a mano o con `db push`.

ALTER TABLE "hce"."prescripciones" ADD COLUMN IF NOT EXISTS "internacion_id" UUID;
