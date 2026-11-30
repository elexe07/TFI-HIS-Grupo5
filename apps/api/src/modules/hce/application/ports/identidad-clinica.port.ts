export const IDENTIDAD_CLINICA = Symbol('IDENTIDAD_CLINICA');

export interface IdentidadClinicaPort {
  buscarPacienteIdPorUsuarioId(usuarioId: string): Promise<string | null>;
  buscarMedicoIdPorUsuarioId(usuarioId: string): Promise<string | null>;
  existePaciente(pacienteId: string): Promise<boolean>;
}
