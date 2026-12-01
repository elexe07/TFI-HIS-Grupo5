-- Migración: reparar_camas_con_internacion_activa (solo datos)
-- Antes se podía liberar a mano una cama con un paciente internado, y eso impedía dar el alta.
-- La API ya no lo permite. Esto repara las camas que hayan quedado así; si no hay, no cambia nada.

UPDATE "recursos"."camas" AS c
SET "estado" = 'OCUPADA', "updated_at" = now()
FROM "recursos"."internaciones" AS i
WHERE i."cama_id" = c."id"
  AND i."estado" = 'ACTIVA'
  AND c."estado" <> 'OCUPADA';
