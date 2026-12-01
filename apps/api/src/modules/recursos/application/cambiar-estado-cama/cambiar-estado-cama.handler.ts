import { Inject, Injectable } from '@nestjs/common';
import type { CasoDeUso } from '../../../../building-blocks/application';
import {
  CamaConInternacionActiva,
  CamaNoEncontrada,
  CAMA_REPOSITORY,
  type CamaRepository,
  EstadoCama,
  INTERNACION_REPOSITORY,
  type InternacionRepository,
  OcupacionManualNoPermitida,
} from '../../domain';
import { mapearCamaADto, type CamaDto } from '../cama.dto';
import type { CambiarEstadoCamaCommand } from './cambiar-estado-cama.command';

/**
 * REC-03. Cambio manual (limpieza, bloqueo). Ocupar y desocupar por un paciente solo se hace
 * al internar o dar el alta: si no, la cama y la internación quedan inconsistentes.
 */
@Injectable()
export class CambiarEstadoCamaHandler implements CasoDeUso<CambiarEstadoCamaCommand, CamaDto> {
  constructor(
    @Inject(CAMA_REPOSITORY)
    private readonly camas: CamaRepository,
    @Inject(INTERNACION_REPOSITORY)
    private readonly internaciones: InternacionRepository,
  ) {}

  async ejecutar(command: CambiarEstadoCamaCommand): Promise<CamaDto> {
    const cama = await this.camas.buscarPorId(command.camaId);
    if (!cama) {
      throw new CamaNoEncontrada(command.camaId);
    }

    if (command.nuevoEstado === EstadoCama.OCUPADA) {
      throw new OcupacionManualNoPermitida();
    }
    if (await this.internaciones.buscarActivaPorCamaId(cama.id)) {
      throw new CamaConInternacionActiva(cama.id);
    }

    cama.cambiarEstado(command.nuevoEstado);
    await this.camas.guardar(cama);

    return mapearCamaADto(cama);
  }
}
