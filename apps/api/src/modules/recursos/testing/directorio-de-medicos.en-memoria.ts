import type { DirectorioDeMedicos } from '../domain/directorio-de-medicos';

export class DirectorioDeMedicosEnMemoria implements DirectorioDeMedicos {
  private readonly medicosPorUsuario = new Map<string, string>();

  registrar(usuarioId: string, medicoId: string): void {
    this.medicosPorUsuario.set(usuarioId, medicoId);
  }

  medicoIdDelUsuario(usuarioId: string): Promise<string | null> {
    return Promise.resolve(this.medicosPorUsuario.get(usuarioId) ?? null);
  }
}
