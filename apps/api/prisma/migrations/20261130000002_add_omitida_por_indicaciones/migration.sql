-- Migración: add_omitida_por_indicaciones
-- Quién omitió la dosis. Queda en NULL para las omisiones anteriores, que no guardaban al autor.

ALTER TABLE "enfermeria"."indicaciones" ADD COLUMN "omitida_por" UUID;
