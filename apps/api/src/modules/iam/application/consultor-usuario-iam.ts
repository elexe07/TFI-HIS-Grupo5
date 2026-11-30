import { Inject, Injectable } from '@nestjs/common';
import type { NombreRol } from '../domain/permisos';
import { USUARIO_REPOSITORY, type UsuarioRepository } from '../domain/usuario.repository';

/** Puerto público de lectura para que otros módulos validen existencia, estado activo y rol en IAM. */
@Injectable()
export class ConsultorUsuarioIam {
  constructor(@Inject(USUARIO_REPOSITORY) private readonly usuarios: UsuarioRepository) {}

  async obtenerActivoConRol(usuarioId: string): Promise<{ id: string; rol: NombreRol } | null> {
    const usuario = await this.usuarios.buscarPorId(usuarioId);
    if (!usuario || !usuario.activo) return null;
    return { id: usuario.id, rol: usuario.rol.nombre };
  }

  async obtenerEstado(
    usuarioId: string,
  ): Promise<{ id: string; activo: boolean; rol: NombreRol } | null> {
    const usuario = await this.usuarios.buscarPorId(usuarioId);
    if (!usuario) return null;
    return { id: usuario.id, activo: usuario.activo, rol: usuario.rol.nombre };
  }
}
