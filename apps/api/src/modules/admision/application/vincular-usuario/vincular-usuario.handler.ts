import { Inject, Injectable, Optional } from '@nestjs/common';
import { type CasoDeUso, CLOCK, type Clock } from '../../../../building-blocks/application';
import { ConsultorUsuarioIam } from '../../../iam/public';
import {
  PacienteNoEncontrado,
  UsuarioIamInvalido,
  UsuarioYaVinculado,
} from '../../domain/errores';
import { PACIENTE_REPOSITORY, type PacienteRepository } from '../../domain/paciente.repository';
import { aPacienteDto, type PacienteDto } from '../paciente.dto';
import type { VincularUsuarioCommand } from './vincular-usuario.command';

/** Vincula una ficha de paciente con su usuario del portal (PATCH /pacientes/:id/usuario). */
@Injectable()
export class VincularUsuarioHandler implements CasoDeUso<VincularUsuarioCommand, PacienteDto> {
  constructor(
    @Inject(PACIENTE_REPOSITORY) private readonly pacientes: PacienteRepository,
    @Inject(CLOCK) private readonly reloj: Clock,
    @Optional() private readonly usuariosIam?: ConsultorUsuarioIam,
  ) {}

  async ejecutar(command: VincularUsuarioCommand): Promise<PacienteDto> {
    const paciente = await this.pacientes.buscarPorId(command.pacienteId);
    if (!paciente) throw new PacienteNoEncontrado(command.pacienteId);

    if (this.usuariosIam) {
      const usuario = await this.usuariosIam.obtenerActivoConRol(command.usuarioId);
      if (!usuario || usuario.rol !== 'PACIENTE') {
        throw new UsuarioIamInvalido(
          'El usuarioId debe corresponder a un usuario activo con rol PACIENTE',
        );
      }
    }

    const yaVinculado = await this.pacientes.buscarPorUsuarioId(command.usuarioId);
    if (yaVinculado && yaVinculado.id !== paciente.id) throw new UsuarioYaVinculado();

    paciente.vincularUsuario(command.usuarioId, this.reloj.ahora());
    await this.pacientes.guardar(paciente);
    return aPacienteDto(paciente);
  }
}
