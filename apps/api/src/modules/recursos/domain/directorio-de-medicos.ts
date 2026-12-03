export const DIRECTORIO_DE_MEDICOS = Symbol('DIRECTORIO_DE_MEDICOS');

/**
 * Puerto hacia Admisión: resuelve el perfil médico de un usuario del sistema.
 * Se usa para que un médico solo pueda internar pacientes a su nombre.
 */
export interface DirectorioDeMedicos {
  /** Id del médico vinculado al usuario, o null si el usuario no tiene perfil médico. */
  medicoIdDelUsuario(usuarioId: string): Promise<string | null>;
}
