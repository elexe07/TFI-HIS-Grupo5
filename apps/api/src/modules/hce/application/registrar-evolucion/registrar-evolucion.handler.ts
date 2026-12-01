import { Inject, Injectable } from '@nestjs/common';
import {
  type CasoDeUso,
  CLOCK,
  type Clock,
  EVENT_BUS,
  type EventBus,
} from '../../../../building-blocks/application';
import { Prohibido } from '../../../../building-blocks/domain';
import { HistoriaClinicaNoEncontrada, ReferenciaAjenaAlPaciente } from '../../domain/errores';
import { HistoriaClinica } from '../../domain/historia-clinica';
import {
  HISTORIA_CLINICA_REPOSITORY,
  type HistoriaClinicaRepository,
} from '../../domain/historia-clinica.repository';
import { IDENTIDAD_CLINICA, type IdentidadClinicaPort } from '../ports/identidad-clinica.port';
import type { RegistrarEvolucionCommand } from './registrar-evolucion.command';

@Injectable()
export class RegistrarEvolucionHandler implements CasoDeUso<
  RegistrarEvolucionCommand,
  { id: string }
> {
  constructor(
    @Inject(HISTORIA_CLINICA_REPOSITORY)
    private readonly repo: HistoriaClinicaRepository,
    @Inject(IDENTIDAD_CLINICA)
    private readonly identidad: IdentidadClinicaPort,
    @Inject(EVENT_BUS)
    private readonly bus: EventBus,
    @Inject(CLOCK)
    private readonly reloj: Clock,
  ) {}

  async ejecutar(command: RegistrarEvolucionCommand): Promise<{ id: string }> {
    const medicoId = await this.identidad.buscarMedicoIdPorUsuarioId(command.medicoId);
    if (!medicoId) {
      throw new Prohibido(
        'El usuario autenticado no tiene un perfil médico asociado',
        'MEDICO_NO_VINCULADO',
      );
    }

    await this.verificarReferencias(command);

    let historia = await this.repo.buscarPorPacienteId(command.pacienteId);
    if (!historia) {
      const existePaciente = await this.identidad.existePaciente(command.pacienteId);
      if (!existePaciente) {
        throw new HistoriaClinicaNoEncontrada(`para el paciente ${command.pacienteId}`);
      }
      historia = HistoriaClinica.abrir(command.pacienteId, this.reloj.ahora());
    }

    const evolucion = historia.registrarEvolucion(
      medicoId,
      command.motivo,
      command.diagnostico,
      this.reloj.ahora(),
      command.tratamiento,
      command.turnoId,
      command.internacionId,
    );

    await this.repo.guardar(historia);
    await this.bus.publicar(historia.extraerEventos());

    return { id: evolucion.id };
  }

  /** Facturación cobra según el turno o la internación: tienen que ser del paciente. */
  private async verificarReferencias(command: RegistrarEvolucionCommand): Promise<void> {
    const { pacienteId, turnoId, internacionId } = command;
    if (turnoId && (await this.identidad.buscarPacienteIdDelTurno(turnoId)) !== pacienteId) {
      throw new ReferenciaAjenaAlPaciente('turno');
    }
    if (!internacionId) return;
    const internacion = await this.identidad.buscarInternacion(internacionId);
    if (internacion?.pacienteId !== pacienteId) {
      throw new ReferenciaAjenaAlPaciente('internación');
    }
  }
}
