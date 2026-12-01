import { validarEnv } from './env';

describe('validarEnv', () => {
  const minimo = { DATABASE_URL: 'postgresql://x', JWT_SECRET: 's' };

  it('completa valores por defecto', () => {
    const env = validarEnv(minimo);
    expect(env.PORT).toBe(3000);
    expect(env.NODE_ENV).toBe('development');
    expect(env.JWT_EXPIRES_IN).toBe('8h');
  });

  it('falla con un mensaje claro si falta DATABASE_URL', () => {
    expect(() => validarEnv({ JWT_SECRET: 's' })).toThrow(/DATABASE_URL/);
  });

  it('en producción rechaza el JWT_SECRET de ejemplo y acepta uno largo', () => {
    const produccion = { ...minimo, NODE_ENV: 'production' };

    expect(() => validarEnv({ ...produccion, JWT_SECRET: 'cambiar-este-secreto' })).toThrow(
      /JWT_SECRET/,
    );
    expect(validarEnv({ ...produccion, JWT_SECRET: 'x'.repeat(32) }).JWT_SECRET).toHaveLength(32);
  });

  it('convierte PORT a número', () => {
    expect(validarEnv({ ...minimo, PORT: '4000' }).PORT).toBe(4000);
  });
});
