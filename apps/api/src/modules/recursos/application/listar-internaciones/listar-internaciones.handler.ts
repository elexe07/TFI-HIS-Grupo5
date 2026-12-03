import { Inject, Injectable } from '@nestjs/common';
import type { CasoDeUso } from '../../../../building-blocks/application';
import {
  DIRECTORIO_DE_MEDICOS,
  INTERNACION_REPOSITORY,
  type DirectorioDeMedicos,
  type InternacionRepository,
} from '../../domain';
import { mapearInternacionADto, type InternacionDto } from '../internacion.dto';
import { medicoDelSolicitante } from '../medico-del-solicitante';
import type { ListarInternacionesQuery } from './listar-internaciones.query';

/** Lista internaciones. Un médico solo ve las que están a su nombre. */
@Injectable()
export class ListarInternacionesHandler implements CasoDeUso<
  ListarInternacionesQuery,
  InternacionDto[]
> {
  constructor(
    @Inject(INTERNACION_REPOSITORY)
    private readonly internaciones: InternacionRepository,
    @Inject(DIRECTORIO_DE_MEDICOS)
    private readonly medicos: DirectorioDeMedicos,
  ) {}

  async ejecutar(query: ListarInternacionesQuery): Promise<InternacionDto[]> {
    const medicoId = await medicoDelSolicitante(this.medicos, query.solicitante);
    const lista = await this.internaciones.buscarTodas({
      estado: query.estado,
      medicoId: medicoId ?? undefined,
    });
    return lista.map(mapearInternacionADto);
  }
}
