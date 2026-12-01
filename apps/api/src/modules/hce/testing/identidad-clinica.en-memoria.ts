import type {
  IdentidadClinicaPort,
  InternacionDePaciente,
} from '../application/ports/identidad-clinica.port';

export class IdentidadClinicaEnMemoria implements IdentidadClinicaPort {
  private readonly pacientesPorUsuario = new Map<string, string>();
  private readonly medicosPorUsuario = new Map<string, string>();
  private readonly pacientesExistentes = new Set<string>();
  private readonly internaciones = new Map<string, InternacionDePaciente>();
  private readonly turnos = new Map<string, string>();

  registrarInternacion(id: string, internacion: InternacionDePaciente): void {
    this.internaciones.set(id, internacion);
  }

  registrarTurno(id: string, pacienteId: string): void {
    this.turnos.set(id, pacienteId);
  }

  registrarPaciente(usuarioId: string, pacienteId: string): void {
    this.pacientesPorUsuario.set(usuarioId, pacienteId);
    this.pacientesExistentes.add(pacienteId);
  }

  registrarPacienteExistente(pacienteId: string): void {
    this.pacientesExistentes.add(pacienteId);
  }

  registrarMedico(usuarioId: string, medicoId: string): void {
    this.medicosPorUsuario.set(usuarioId, medicoId);
  }

  buscarPacienteIdPorUsuarioId(usuarioId: string): Promise<string | null> {
    return Promise.resolve(this.pacientesPorUsuario.get(usuarioId) ?? null);
  }

  buscarMedicoIdPorUsuarioId(usuarioId: string): Promise<string | null> {
    return Promise.resolve(this.medicosPorUsuario.get(usuarioId) ?? null);
  }

  existePaciente(pacienteId: string): Promise<boolean> {
    return Promise.resolve(this.pacientesExistentes.has(pacienteId));
  }

  buscarInternacion(internacionId: string): Promise<InternacionDePaciente | null> {
    return Promise.resolve(this.internaciones.get(internacionId) ?? null);
  }

  buscarPacienteIdDelTurno(turnoId: string): Promise<string | null> {
    return Promise.resolve(this.turnos.get(turnoId) ?? null);
  }
}
