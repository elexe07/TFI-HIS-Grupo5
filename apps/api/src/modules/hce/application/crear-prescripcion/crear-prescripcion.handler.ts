import { Inject, Injectable } from '@nestjs/common';
import {
  type CasoDeUso,
  CLOCK,
  type Clock,
  EVENT_BUS,
  type EventBus,
} from '../../../../building-blocks/application';
import { Prohibido } from '../../../../building-blocks/domain';
import {
  HistoriaClinicaNoEncontrada,
  InternacionNoActiva,
  ReferenciaAjenaAlPaciente,
} from '../../domain/errores';
import { HistoriaClinica } from '../../domain/historia-clinica';
import {
  HISTORIA_CLINICA_REPOSITORY,
  type HistoriaClinicaRepository,
} from '../../domain/historia-clinica.repository';
import { IDENTIDAD_CLINICA, type IdentidadClinicaPort } from '../ports/identidad-clinica.port';
import type { CrearPrescripcionCommand } from './crear-prescripcion.command';

@Injectable()
export class CrearPrescripcionHandler implements CasoDeUso<
  CrearPrescripcionCommand,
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

  async ejecutar(command: CrearPrescripcionCommand): Promise<{ id: string }> {
    const medicoId = await this.identidad.buscarMedicoIdPorUsuarioId(command.medicoId);
    if (!medicoId) {
      throw new Prohibido(
        'El usuario autenticado no tiene un perfil médico asociado',
        'MEDICO_NO_VINCULADO',
      );
    }

    await this.verificarInternacion(command);

    let historia = await this.repo.buscarPorPacienteId(command.pacienteId);
    if (!historia) {
      const existePaciente = await this.identidad.existePaciente(command.pacienteId);
      if (!existePaciente) {
        throw new HistoriaClinicaNoEncontrada(`para el paciente ${command.pacienteId}`);
      }
      historia = HistoriaClinica.abrir(command.pacienteId, this.reloj.ahora());
    }

    const prescripcion = historia.crearPrescripcion(
      medicoId,
      command.medicamento,
      command.dosis,
      command.frecuenciaHoras,
      command.duracionDias,
      this.reloj.ahora(),
      command.evolucionId,
      command.internacionId,
    );

    await this.repo.guardar(historia);
    await this.bus.publicar(historia.extraerEventos());

    return { id: prescripcion.id };
  }

  /** Las dosis y sus cargos salen de esta internación: tiene que ser del paciente y estar activa. */
  private async verificarInternacion(command: CrearPrescripcionCommand): Promise<void> {
    if (!command.internacionId) return;
    const internacion = await this.identidad.buscarInternacion(command.internacionId);
    if (internacion?.pacienteId !== command.pacienteId) {
      throw new ReferenciaAjenaAlPaciente('internación');
    }
    if (!internacion.activa) throw new InternacionNoActiva();
  }
}
