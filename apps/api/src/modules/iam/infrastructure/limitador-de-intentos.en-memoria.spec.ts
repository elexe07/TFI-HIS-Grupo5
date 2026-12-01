import { RelojFijo } from '../../../building-blocks/testing';
import {
  LimitadorDeIntentosEnMemoria,
  MAX_INTENTOS,
  VENTANA_MINUTOS,
} from './limitador-de-intentos.en-memoria';

describe('LimitadorDeIntentosEnMemoria', () => {
  let reloj: RelojFijo;
  let limitador: LimitadorDeIntentosEnMemoria;

  const agotar = (clave: string) => {
    for (let i = 0; i < MAX_INTENTOS; i++) expect(limitador.registrar(clave)).toBe(true);
  };

  beforeEach(() => {
    reloj = new RelojFijo();
    limitador = new LimitadorDeIntentosEnMemoria(reloj);
  });

  it('bloquea al superar el máximo, sin afectar a otras claves', () => {
    agotar('a');

    expect(limitador.registrar('a')).toBe(false);
    expect(limitador.registrar('b')).toBe(true);
  });

  it('vuelve a permitir cuando vence la ventana', () => {
    agotar('a');
    reloj.avanzarMinutos(VENTANA_MINUTOS);

    expect(limitador.registrar('a')).toBe(true);
  });

  it('limpiar reinicia la cuenta', () => {
    agotar('a');
    limitador.limpiar('a');

    expect(limitador.registrar('a')).toBe(true);
  });
});
