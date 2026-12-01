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
import type { RegistrarEvolucionCommand } from './registrar-evolucion.command';

@Injectable()
export class RegistrarEvolucionHandler implements CasoDeUso<
  RegistrarEvolucionCommand,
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

  async ejecutar(command: RegistrarEvolucionCommand): Promise<{ id: string }> {
    let historia = await this.repo.buscarPorPacienteId(command.pacienteId);
    if (!historia) {
      if (this.repo.existePaciente && !(await this.repo.existePaciente(command.pacienteId))) {
        throw new HistoriaClinicaNoEncontrada(`para el paciente ${command.pacienteId}`);
      }
      historia = HistoriaClinica.abrir(command.pacienteId, this.reloj.ahora());
      await this.repo.guardar(historia);
    }

    if (command.turnoId && this.repo.existeTurnoDePaciente) {
      const turnoValido = await this.repo.existeTurnoDePaciente(command.turnoId, command.pacienteId);
      if (!turnoValido) {
        throw new ParametroInvalidoHCE(
          `El turno ${command.turnoId} no existe o no pertenece al paciente`,
        );
      }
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

    const evolucion = historia.registrarEvolucion(
      command.medicoId,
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
}
