import type {
  FiltrosNotasEnfermeria,
  NotaEnfermeriaRepository,
} from '../domain/nota-enfermeria.repository';
import type { NotaDeEnfermeria } from '../domain/nota-enfermeria';

export class NotaEnfermeriaRepositoryEnMemoria implements NotaEnfermeriaRepository {
  private readonly items: NotaDeEnfermeria[] = [];

  async guardar(nota: NotaDeEnfermeria): Promise<void> {
    this.items.push(nota);
  }

  async listar(filtros: FiltrosNotasEnfermeria): Promise<NotaDeEnfermeria[]> {
    let resultado = [...this.items];

    if (filtros.pacienteId) {
      resultado = resultado.filter((n) => n.pacienteId === filtros.pacienteId);
    }
    if (filtros.internacionId) {
      resultado = resultado.filter((n) => n.internacionId === filtros.internacionId);
    }

    const ordenados = resultado.sort(
      (a, b) => b.registradoEn.getTime() - a.registradoEn.getTime(),
    );
    const limit = Math.min(Math.max(filtros.limit ?? 100, 1), 200);
    const offset = Math.max(filtros.offset ?? 0, 0);
    return ordenados.slice(offset, offset + limit);
  }

  limpiar(): void {
    this.items.length = 0;
  }
}
