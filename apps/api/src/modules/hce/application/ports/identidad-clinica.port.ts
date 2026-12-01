export const IDENTIDAD_CLINICA = Symbol('IDENTIDAD_CLINICA');

export interface InternacionDePaciente {
  readonly pacienteId: string;
  readonly activa: boolean;
}

export interface IdentidadClinicaPort {
  buscarPacienteIdPorUsuarioId(usuarioId: string): Promise<string | null>;
  buscarMedicoIdPorUsuarioId(usuarioId: string): Promise<string | null>;
  existePaciente(pacienteId: string): Promise<boolean>;
  buscarInternacion(internacionId: string): Promise<InternacionDePaciente | null>;
  buscarPacienteIdDelTurno(turnoId: string): Promise<string | null>;
}
