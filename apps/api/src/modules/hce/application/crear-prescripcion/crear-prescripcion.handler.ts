import { Inject, Injectable } from '@nestjs/common';
import {
  type CasoDeUso,
  CLOCK,
  type Clock,
  EVENT_BUS,
  type EventBus,
} from '../../../../building-blocks/application';
import { HistoriaClinicaNoEncontrada, ParametroInvalidoHCE } from '../../domain/errores';
import { HistoriaClinica } from '../../domain/historia-clinica';
import {
  HISTORIA_CLINICA_REPOSITORY,
  type HistoriaClinicaRepository,
} from '../../domain/historia-clinica.repository';
import type { CrearPrescripcionCommand } from './crear-prescripcion.command';

@Injectable()
export class CrearPrescripcionHandler implements CasoDeUso<
  CrearPrescripcionCommand,
  { id: string }
> {
  constructor(
    @Inject(HISTORIA_CLINICA_REPOSITORY)
    private readonly repo: HistoriaClinicaRepository,
    @Inject(EVENT_BUS)
    private readonly bus: EventBus,
    @Inject(CLOCK)
    private readonly reloj: Clock,
  ) {}

  async ejecutar(command: CrearPrescripcionCommand): Promise<{ id: string }> {
    let historia = await this.repo.buscarPorPacienteId(command.pacienteId);
    if (!historia) {
      if (this.repo.existePaciente && !(await this.repo.existePaciente(command.pacienteId))) {
        throw new HistoriaClinicaNoEncontrada(`para el paciente ${command.pacienteId}`);
      }
      historia = HistoriaClinica.abrir(command.pacienteId, this.reloj.ahora());
      await this.repo.guardar(historia);
    }

    if (command.evolucionId && !historia.evoluciones.some((e) => e.id === command.evolucionId)) {
      throw new ParametroInvalidoHCE(
        `La evolución ${command.evolucionId} no pertenece a la historia clínica del paciente`,
      );
    }

    if (command.internacionId && this.repo.existeInternacionDePaciente) {
      const internacionValida = await this.repo.existeInternacionDePaciente(
        command.internacionId,
        command.pacienteId,
      );
      if (!internacionValida) {
        throw new ParametroInvalidoHCE(
          `La internación ${command.internacionId} no existe o no pertenece al paciente`,
        );
      }
    }

    const prescripcion = historia.crearPrescripcion(
      command.medicoId,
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
}
