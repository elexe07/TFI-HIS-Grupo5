import { FechaFueraDeRango } from './errores';
import { verificarFechaDeclarada } from './fecha-declarada';

describe('verificarFechaDeclarada', () => {
  const ahora = new Date('2026-11-30T12:00:00Z');

  it.each(['2026-11-30T12:00:00Z', '2026-11-30T12:05:00Z', '2026-11-29T12:00:00Z'])(
    'acepta %s',
    (fecha) => {
      expect(() => verificarFechaDeclarada(new Date(fecha), ahora)).not.toThrow();
    },
  );

  it.each(['2026-11-30T12:06:00Z', '2026-11-29T11:59:00Z', 'fecha-invalida'])(
    'rechaza %s',
    (fecha) => {
      expect(() => verificarFechaDeclarada(new Date(fecha), ahora)).toThrow(FechaFueraDeRango);
    },
  );
});
