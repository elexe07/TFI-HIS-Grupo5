import { Inject, Injectable, Optional } from '@nestjs/common';
import {
  type CasoDeUso,
  CLOCK,
  type Clock,
  EVENT_BUS,
  type EventBus,
} from '../../../../building-blocks/application';
import { ConsultorUsuarioIam } from '../../../iam/public';
import { Cobertura } from '../../domain/cobertura';
import { Documento } from '../../domain/documento';
import {
  PacienteYaExiste,
  UsuarioIamInvalido,
  UsuarioYaVinculado,
} from '../../domain/errores';
import { Paciente } from '../../domain/paciente';
import { PACIENTE_REPOSITORY, type PacienteRepository } from '../../domain/paciente.repository';
import { aPacienteDto, type PacienteDto } from '../paciente.dto';
import type { RegistrarPacienteCommand } from './registrar-paciente.command';

/** ADM-01. Registra un nuevo paciente y emite PacienteRegistrado. */
@Injectable()
export class RegistrarPacienteHandler implements CasoDeUso<RegistrarPacienteCommand, PacienteDto> {
  constructor(
    @Inject(PACIENTE_REPOSITORY) private readonly pacientes: PacienteRepository,
    @Inject(EVENT_BUS) private readonly bus: EventBus,
    @Inject(CLOCK) private readonly reloj: Clock,
    @Optional() private readonly usuariosIam?: ConsultorUsuarioIam,
  ) {}

  async ejecutar(command: RegistrarPacienteCommand): Promise<PacienteDto> {
    const documento = Documento.crear(command.tipoDocumento, command.numeroDocumento);

    const existente = await this.pacientes.buscarPorDocumento(documento.tipo, documento.numero);
    if (existente) {
      throw new PacienteYaExiste(documento.toString());
    }
    // Un usuario del portal tiene una sola ficha (en la base es único: sin esto sería un 500).
    if (command.usuarioId) {
      if (this.usuariosIam) {
        const usuario = await this.usuariosIam.obtenerActivoConRol(command.usuarioId);
        if (!usuario || usuario.rol !== 'PACIENTE') {
          throw new UsuarioIamInvalido(
            'El usuarioId debe corresponder a un usuario activo con rol PACIENTE',
          );
        }
      }
      if (await this.pacientes.buscarPorUsuarioId(command.usuarioId)) {
        throw new UsuarioYaVinculado();
      }
    }

    const cobertura = Cobertura.crear(command.obraSocialCodigo, command.numeroAfiliado);

    const paciente = Paciente.crear(
      {
        usuarioId: command.usuarioId,
        documento,
        nombre: command.nombre,
        apellido: command.apellido,
        fechaNacimiento: command.fechaNacimiento,
        sexo: command.sexo,
        telefono: command.telefono,
        email: command.email,
        cobertura,
      },
      this.reloj.ahora(),
    );

    await this.pacientes.guardar(paciente);
    await this.bus.publicar(paciente.extraerEventos());

    return aPacienteDto(paciente);
  }
}
