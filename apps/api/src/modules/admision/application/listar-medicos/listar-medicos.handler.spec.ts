import { Medico } from '../../domain/medico';
import { MedicoRepositoryEnMemoria } from '../../testing/medico.repository.en-memoria';
import { ListarMedicosHandler } from './listar-medicos.handler';

describe('ListarMedicosHandler', () => {
  it('debería listar los médicos, sin el id de usuario si lo pide un paciente', async () => {
    const repo = new MedicoRepositoryEnMemoria();
    const handler = new ListarMedicosHandler(repo);
    const ahora = new Date('2026-10-23T10:00:00Z');

    await repo.guardar(
      Medico.crear(
        {
          usuarioId: 'u1',
          matricula: 'M1',
          nombre: 'Juan',
          apellido: 'Pérez',
          especialidad: 'Pediatría',
        },
        ahora,
      ),
    );

    const paraPersonal = await handler.ejecutar({ usuarioId: 'u2', esPaciente: false });
    expect(paraPersonal).toHaveLength(1);
    expect(paraPersonal[0]).toMatchObject({ matricula: 'M1', usuarioId: 'u1' });

    const paraPaciente = await handler.ejecutar({ usuarioId: 'u3', esPaciente: true });
    expect(paraPaciente[0]?.matricula).toBe('M1');
    expect(paraPaciente[0]?.usuarioId).toBeUndefined();
  });
});
