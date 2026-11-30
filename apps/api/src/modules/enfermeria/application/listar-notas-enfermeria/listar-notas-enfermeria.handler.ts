import { Inject, Injectable } from '@nestjs/common';
import type { CasoDeUso } from '../../../../building-blocks/application';
import { FiltroListadoRequerido } from '../../domain/errores';
import {
  NOTA_ENFERMERIA_REPOSITORY,
  type NotaEnfermeriaRepository,
} from '../../domain/nota-enfermeria.repository';
import { mapearNotaADto, type NotaEnfermeriaDto } from '../nota-enfermeria.dto';

export class ListarNotasEnfermeriaQuery {
  constructor(
    readonly filtros: {
      pacienteId?: string;
      internacionId?: string;
      limit?: number;
      offset?: number;
    },
  ) {}
}

@Injectable()
export class ListarNotasEnfermeriaHandler implements CasoDeUso<
  ListarNotasEnfermeriaQuery,
  NotaEnfermeriaDto[]
> {
  constructor(
    @Inject(NOTA_ENFERMERIA_REPOSITORY)
    private readonly repository: NotaEnfermeriaRepository,
  ) {}

  async ejecutar(query: ListarNotasEnfermeriaQuery): Promise<NotaEnfermeriaDto[]> {
    if (!query.filtros.pacienteId && !query.filtros.internacionId) {
      throw new FiltroListadoRequerido();
    }

    const listado = await this.repository.listar(query.filtros);
    return listado.map(mapearNotaADto);
  }
}
