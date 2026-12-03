/**
 * Quién hace el pedido, visto desde un caso de uso. Lo arma el controller con el usuario del token.
 * Los casos de uso "propios" lo usan para que un paciente solo vea lo suyo
 * y un médico solo opere a su nombre.
 */
export interface Solicitante {
  readonly usuarioId: string;
  readonly esPaciente: boolean;
  readonly esMedico: boolean;
}

/** Arma el Solicitante a partir del usuario autenticado (`@UsuarioActual()`). */
export const solicitanteDe = (usuario: { id: string; rol: string }): Solicitante => ({
  usuarioId: usuario.id,
  esPaciente: usuario.rol === 'PACIENTE',
  esMedico: usuario.rol === 'MEDICO',
});
