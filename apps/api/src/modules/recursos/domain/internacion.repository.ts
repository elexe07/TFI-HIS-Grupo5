import type { Id } from '../../../building-blocks/domain';
import type { Internacion } from './internacion';

export const INTERNACION_REPOSITORY = Symbol('InternacionRepository');

export interface InternacionRepository {
  buscarPorId(id: Id): Promise<Internacion | null>;
  buscarActivaPorPacienteId(pacienteId: Id): Promise<Internacion | null>;
  buscarActivaPorCamaId(camaId: Id): Promise<Internacion | null>;
  /** Filtros opcionales: estado y médico responsable. */
  buscarTodas(params?: { estado?: string; medicoId?: Id }): Promise<Internacion[]>;
  guardar(internacion: Internacion): Promise<void>;
}
