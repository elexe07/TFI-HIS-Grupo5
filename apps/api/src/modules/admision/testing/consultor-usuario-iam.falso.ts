import type { ConsultorUsuarioIam, NombreRol } from '../../iam/public';

/** Consultor de IAM para tests: solo conoce los usuarios que se le pasan. */
export function consultorUsuarioIamFalso(
  usuarios: Record<string, { rol: NombreRol; activo?: boolean }>,
): ConsultorUsuarioIam {
  const obtenerEstado: ConsultorUsuarioIam['obtenerEstado'] = (id) => {
    const usuario = usuarios[id];
    return Promise.resolve(
      usuario ? { id, activo: usuario.activo ?? true, rol: usuario.rol } : null,
    );
  };
  const obtenerActivoConRol: ConsultorUsuarioIam['obtenerActivoConRol'] = async (id) => {
    const estado = await obtenerEstado(id);
    return estado?.activo ? { id, rol: estado.rol } : null;
  };
  return { obtenerEstado, obtenerActivoConRol } as ConsultorUsuarioIam;
}
