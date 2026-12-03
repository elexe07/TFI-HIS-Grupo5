import { Inject, Injectable } from '@nestjs/common';
import type { CasoDeUso, EventBus } from '../../../../building-blocks/application';
import { EVENT_BUS } from '../../../../building-blocks/application';
import {
  CamaNoEncontrada,
  CamaNoLibre,
  DIRECTORIO_DE_MEDICOS,
  EstadoCama,
  Internacion,
  InternacionAOtroMedico,
  PacienteYaInternado,
  CAMA_REPOSITORY,
  INTERNACION_REPOSITORY,
  type CamaRepository,
  type DirectorioDeMedicos,
  type InternacionRepository,
} from '../../domain';
import { mapearInternacionADto, type InternacionDto } from '../internacion.dto';
import { medicoDelSolicitante } from '../medico-del-solicitante';
import type { InternarPacienteCommand } from './internar-paciente.command';

/** REC-01. Internar paciente en una cama libre. Un médico solo puede internar a su nombre. */
@Injectable()
export class InternarPacienteHandler implements CasoDeUso<InternarPacienteCommand, InternacionDto> {
  // eslint-disable-next-line max-params -- inyección de dependencias
  constructor(
    @Inject(CAMA_REPOSITORY)
    private readonly camas: CamaRepository,
    @Inject(INTERNACION_REPOSITORY)
    private readonly internaciones: InternacionRepository,
    @Inject(EVENT_BUS)
    private readonly eventBus: EventBus,
    @Inject(DIRECTORIO_DE_MEDICOS)
    private readonly medicos: DirectorioDeMedicos,
  ) {}

  async ejecutar(command: InternarPacienteCommand): Promise<InternacionDto> {
    await this.verificarQueElMedicoInternaASuNombre(command);

    const cama = await this.camas.buscarPorId(command.camaId);
    if (!cama) {
      throw new CamaNoEncontrada(command.camaId);
    }

    if (cama.estado !== EstadoCama.LIBRE) {
      throw new CamaNoLibre(cama.id, cama.estado);
    }

    const internacionActivaPaciente = await this.internaciones.buscarActivaPorPacienteId(
      command.pacienteId,
    );
    if (internacionActivaPaciente) {
      throw new PacienteYaInternado(command.pacienteId);
    }

    const internacion = Internacion.crear({
      pacienteId: command.pacienteId,
      camaId: command.camaId,
      medicoId: command.medicoId,
      motivo: command.motivo,
      ingresoEn: command.ingresoEn,
    });

    cama.ocupar();

    await this.internaciones.guardar(internacion);
    await this.camas.guardar(cama);

    const eventos = internacion.extraerEventos();
    await this.eventBus.publicar(eventos);

    return mapearInternacionADto(internacion);
  }

  private async verificarQueElMedicoInternaASuNombre(
    command: InternarPacienteCommand,
  ): Promise<void> {
    const medicoId = await medicoDelSolicitante(this.medicos, command.solicitante);
    if (medicoId && medicoId !== command.medicoId) throw new InternacionAOtroMedico();
  }
}
