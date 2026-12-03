import type { Solicitante } from '../../../building-blocks/application';
import { type DirectorioDeMedicos, MedicoNoVinculado } from '../domain';

/**
 * Si quien pide es un médico, devuelve el id de su perfil médico (o lanza MedicoNoVinculado
 * si no tiene uno). Si no es médico devuelve null: no hay restricción por médico.
 */
export async function medicoDelSolicitante(
  directorio: DirectorioDeMedicos,
  solicitante?: Solicitante,
): Promise<string | null> {
  if (!solicitante?.esMedico) return null;
  const medicoId = await directorio.medicoIdDelUsuario(solicitante.usuarioId);
  if (!medicoId) throw new MedicoNoVinculado();
  return medicoId;
}
