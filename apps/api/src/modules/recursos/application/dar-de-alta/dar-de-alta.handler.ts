import { Inject, Injectable } from '@nestjs/common';
import type { CasoDeUso, Clock, EventBus } from '../../../../building-blocks/application';
import { CLOCK, EVENT_BUS } from '../../../../building-blocks/application';
import {
  CamaNoEncontrada,
  InternacionNoEncontrada,
  CAMA_REPOSITORY,
  INTERNACION_REPOSITORY,
  verificarFechaDeclarada,
  type CamaRepository,
  type InternacionRepository,
} from '../../domain';
import { mapearInternacionADto, type InternacionDto } from '../internacion.dto';
import type { DarDeAltaCommand } from './dar-de-alta.command';

@Injectable()
export class DarDeAltaHandler implements CasoDeUso<DarDeAltaCommand, InternacionDto> {
  constructor(
    @Inject(INTERNACION_REPOSITORY)
    private readonly internaciones: InternacionRepository,
    @Inject(CAMA_REPOSITORY)
    private readonly camas: CamaRepository,
    @Inject(EVENT_BUS)
    private readonly eventBus: EventBus,
    @Inject(CLOCK)
    private readonly reloj: Clock,
  ) {}

  async ejecutar(command: DarDeAltaCommand): Promise<InternacionDto> {
    const ahora = this.reloj.ahora();
    const egresoEn = command.egresoEn ?? ahora;
    verificarFechaDeclarada(egresoEn, ahora);

    const internacion = await this.internaciones.buscarPorId(command.internacionId);
    if (!internacion) {
      throw new InternacionNoEncontrada(command.internacionId);
    }

    const cama = await this.camas.buscarPorId(internacion.camaId);
    if (!cama) {
      throw new CamaNoEncontrada(internacion.camaId);
    }

    internacion.darDeAlta(egresoEn);
    cama.marcarEnLimpieza();

    await this.internaciones.guardar(internacion);
    await this.camas.guardar(cama);

    const eventos = internacion.extraerEventos();
    await this.eventBus.publicar(eventos);

    return mapearInternacionADto(internacion);
  }
}
