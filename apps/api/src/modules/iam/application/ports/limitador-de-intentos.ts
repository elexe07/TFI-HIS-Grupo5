export const LIMITADOR_DE_INTENTOS = Symbol('LIMITADOR_DE_INTENTOS');

/** Puerto: frena los intentos repetidos de inicio de sesión para una misma clave. */
export interface LimitadorDeIntentos {
  /**
   * Cuenta un intento y dice si se permite. Se llama antes de verificar la contraseña, para que
   * los pedidos simultáneos no superen el límite.
   */
  registrar(clave: string): boolean;
  /** Olvida los intentos de la clave (inicio de sesión correcto). */
  limpiar(clave: string): void;
}
