import { Injectable } from '@nestjs/common';
import {
  MedicoNoVinculado,
  ObtenerMedicoDelUsuarioHandler,
  ObtenerMedicoDelUsuarioQuery,
} from '../../admision/public';
import type { DirectorioDeMedicos } from '../domain/directorio-de-medicos';

/** Adaptador: resuelve el médico del usuario con el caso de uso público de Admisión. */
@Injectable()
export class DirectorioDeMedicosAdmision implements DirectorioDeMedicos {
  constructor(private readonly obtenerMedicoDelUsuario: ObtenerMedicoDelUsuarioHandler) {}

  async medicoIdDelUsuario(usuarioId: string): Promise<string | null> {
    try {
      const medico = await this.obtenerMedicoDelUsuario.ejecutar(
        new ObtenerMedicoDelUsuarioQuery(usuarioId),
      );
      return medico.id;
    } catch (error) {
      if (error instanceof MedicoNoVinculado) return null;
      throw error;
    }
  }
}
