import { Inject, Injectable } from '@nestjs/common';
import type { CasoDeUso, Solicitante } from '../../../../building-blocks/application';
import { MEDICO_REPOSITORY, type MedicoRepository } from '../../domain/medico.repository';
import { aMedicoDto, type MedicoDto } from '../medico.dto';

@Injectable()
export class ListarMedicosHandler implements CasoDeUso<Solicitante, MedicoDto[]> {
  constructor(@Inject(MEDICO_REPOSITORY) private readonly medicos: MedicoRepository) {}

  async ejecutar(solicitante: Solicitante): Promise<MedicoDto[]> {
    const lista = (await this.medicos.listar()).map(aMedicoDto);
    if (!solicitante.esPaciente) return lista;
    return lista.map((medico) => ({ ...medico, usuarioId: undefined }));
  }
}
