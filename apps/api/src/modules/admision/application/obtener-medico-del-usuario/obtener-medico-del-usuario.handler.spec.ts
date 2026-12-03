import { MedicoNoVinculado } from '../../domain/errores';
import { Medico } from '../../domain/medico';
import { MedicoRepositoryEnMemoria } from '../../testing/medico.repository.en-memoria';
import { ObtenerMedicoDelUsuarioHandler } from './obtener-medico-del-usuario.handler';
import { ObtenerMedicoDelUsuarioQuery } from './obtener-medico-del-usuario.query';

describe('ObtenerMedicoDelUsuarioHandler', () => {
  let repo: MedicoRepositoryEnMemoria;
  let handler: ObtenerMedicoDelUsuarioHandler;

  beforeEach(() => {
    repo = new MedicoRepositoryEnMemoria();
    handler = new ObtenerMedicoDelUsuarioHandler(repo);
  });

  it('devuelve el perfil médico vinculado al usuario', async () => {
    const medico = Medico.crear(
      {
        usuarioId: 'usuario-medico',
        matricula: 'MN-1234',
        nombre: 'Elena',
        apellido: 'Ríos',
        especialidad: 'Clínica',
      },
      new Date('2026-11-19T10:00:00Z'),
    );
    await repo.guardar(medico);

    const dto = await handler.ejecutar(new ObtenerMedicoDelUsuarioQuery('usuario-medico'));

    expect(dto.id).toBe(medico.id);
  });

  it('si el usuario no tiene perfil médico lanza MedicoNoVinculado', async () => {
    await expect(
      handler.ejecutar(new ObtenerMedicoDelUsuarioQuery('usuario-sin-perfil')),
    ).rejects.toThrow(MedicoNoVinculado);
  });
});
