import type { IdentidadClinicaPort } from '../application/ports/identidad-clinica.port';

export class IdentidadClinicaEnMemoria implements IdentidadClinicaPort {
  private readonly pacientesPorUsuario = new Map<string, string>();
  private readonly medicosPorUsuario = new Map<string, string>();
  private readonly pacientesExistentes = new Set<string>();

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
}
