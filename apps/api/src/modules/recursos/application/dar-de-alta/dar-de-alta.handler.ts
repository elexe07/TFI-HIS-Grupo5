import { Inject, Injectable } from '@nestjs/common';
import type { CasoDeUso, EventBus } from '../../../../building-blocks/application';
import { EVENT_BUS } from '../../../../building-blocks/application';
import {
  AltaDeInternacionAjena,
  CamaNoEncontrada,
  DIRECTORIO_DE_MEDICOS,
  InternacionNoEncontrada,
  CAMA_REPOSITORY,
  INTERNACION_REPOSITORY,
  type CamaRepository,
  type DirectorioDeMedicos,
  type InternacionRepository,
} from '../../domain';
import { mapearInternacionADto, type InternacionDto } from '../internacion.dto';
import { medicoDelSolicitante } from '../medico-del-solicitante';
import type { DarDeAltaCommand } from './dar-de-alta.command';

/** REC-02. Dar de alta una internación activa. Un médico solo da de alta las suyas. */
@Injectable()
export class DarDeAltaHandler implements CasoDeUso<DarDeAltaCommand, InternacionDto> {
  // eslint-disable-next-line max-params -- inyección de dependencias
  constructor(
    @Inject(INTERNACION_REPOSITORY)
    private readonly internaciones: InternacionRepository,
    @Inject(CAMA_REPOSITORY)
    private readonly camas: CamaRepository,
    @Inject(EVENT_BUS)
    private readonly eventBus: EventBus,
    @Inject(DIRECTORIO_DE_MEDICOS)
    private readonly medicos: DirectorioDeMedicos,
  ) {}

  async ejecutar(command: DarDeAltaCommand): Promise<InternacionDto> {
    const internacion = await this.internaciones.buscarPorId(command.internacionId);
    if (!internacion) {
      throw new InternacionNoEncontrada(command.internacionId);
    }

    const medicoId = await medicoDelSolicitante(this.medicos, command.solicitante);
    if (medicoId && internacion.medicoId !== medicoId) {
      throw new AltaDeInternacionAjena();
    }

    const cama = await this.camas.buscarPorId(internacion.camaId);
    if (!cama) {
      throw new CamaNoEncontrada(internacion.camaId);
    }

    internacion.darDeAlta(command.egresoEn);
    cama.marcarEnLimpieza();

    await this.internaciones.guardar(internacion);
    await this.camas.guardar(cama);

    const eventos = internacion.extraerEventos();
    await this.eventBus.publicar(eventos);

    return mapearInternacionADto(internacion);
  }
}
