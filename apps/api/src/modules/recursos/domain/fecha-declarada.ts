import { FechaFueraDeRango } from './errores';

const MINUTO_MS = 60_000;

/** Cuánto hacia atrás se puede cargar un ingreso o un egreso. De estas fechas salen los días de cama. */
export const HORAS_HACIA_ATRAS = 24;
/** Diferencia aceptada entre el reloj del cliente y el del servidor. */
const TOLERANCIA_MINUTOS = 5;

/** Valida una fecha informada por el usuario: ni futura ni más vieja que el margen permitido. */
export function verificarFechaDeclarada(fecha: Date, ahora: Date): void {
  const diferenciaMin = (fecha.getTime() - ahora.getTime()) / MINUTO_MS;
  const enRango = diferenciaMin <= TOLERANCIA_MINUTOS && diferenciaMin >= -HORAS_HACIA_ATRAS * 60;
  if (!enRango) throw new FechaFueraDeRango(HORAS_HACIA_ATRAS);
}
