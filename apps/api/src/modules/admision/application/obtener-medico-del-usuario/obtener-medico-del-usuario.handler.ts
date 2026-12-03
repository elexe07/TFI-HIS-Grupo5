import { Inject, Injectable } from '@nestjs/common';
import type { CasoDeUso } from '../../../../building-blocks/application';
import { MedicoNoVinculado } from '../../domain/errores';
import { MEDICO_REPOSITORY, type MedicoRepository } from '../../domain/medico.repository';
import { aMedicoDto, type MedicoDto } from '../medico.dto';
import type { ObtenerMedicoDelUsuarioQuery } from './obtener-medico-del-usuario.query';

/**
 * El perfil médico vinculado al usuario logueado. Lo usan otros módulos, vía `public/`,
 * para que un médico solo opere a su nombre (p. ej. internar pacientes).
 */
@Injectable()
export class ObtenerMedicoDelUsuarioHandler implements CasoDeUso<
  ObtenerMedicoDelUsuarioQuery,
  MedicoDto
> {
  constructor(@Inject(MEDICO_REPOSITORY) private readonly medicos: MedicoRepository) {}

  async ejecutar(query: ObtenerMedicoDelUsuarioQuery): Promise<MedicoDto> {
    const medico = await this.medicos.buscarPorUsuarioId(query.usuarioId);
    if (!medico) throw new MedicoNoVinculado();
    return aMedicoDto(medico);
  }
}
