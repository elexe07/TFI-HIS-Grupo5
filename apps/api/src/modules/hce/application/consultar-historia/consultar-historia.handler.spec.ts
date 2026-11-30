import { HistoriaClinicaNoEncontrada } from '../../domain/errores';
import { HistoriaClinica } from '../../domain/historia-clinica';
import { HistoriaClinicaRepositoryEnMemoria, IdentidadClinicaEnMemoria } from '../../testing';
import { ConsultarHistoriaQuery } from './consultar-historia.query';
import { ConsultarHistoriaHandler } from './consultar-historia.handler';

describe('HCE-07: Consultar historia clínica', () => {
  const pacienteId = 'paciente-uuid-1';
  const medicoId = 'medico-uuid-1';
  const ahora = new Date('2026-11-04T10:00:00Z');

  let repo: HistoriaClinicaRepositoryEnMemoria;
  let identidad: IdentidadClinicaEnMemoria;

  beforeEach(() => {
    repo = new HistoriaClinicaRepositoryEnMemoria();
    identidad = new IdentidadClinicaEnMemoria();
  });

  it('médico puede consultar la historia completa', async () => {
    const historia = HistoriaClinica.abrir(pacienteId, ahora);
    historia.registrarAlergia('Polen', 'LEVE', ahora, medicoId);
    await repo.guardar(historia);

    const handler = new ConsultarHistoriaHandler(repo, identidad);
    const resultado = await handler.ejecutar(
      new ConsultarHistoriaQuery(pacienteId, {
        id: medicoId,
        rol: 'MEDICO',
      }),
    );

    expect(resultado.pacienteId).toBe(pacienteId);
    expect(resultado.alergias).toHaveLength(1);
  });

  it('lanza HistoriaClinicaNoEncontrada si no existe historia en GET', async () => {
    const handler = new ConsultarHistoriaHandler(repo, identidad);
    await expect(
      handler.ejecutar(
        new ConsultarHistoriaQuery('paciente-inexistente', {
          id: medicoId,
          rol: 'MEDICO',
        }),
      ),
    ).rejects.toThrow(HistoriaClinicaNoEncontrada);
  });

  it('paciente no puede consultar historia de otro paciente', async () => {
    await repo.guardar(HistoriaClinica.abrir(pacienteId, ahora));
    identidad.registrarPaciente('usuario-paciente-2', 'otro-paciente-id');

    const handler = new ConsultarHistoriaHandler(repo, identidad);
    await expect(
      handler.ejecutar(
        new ConsultarHistoriaQuery(pacienteId, {
          id: 'usuario-paciente-2',
          rol: 'PACIENTE',
        }),
      ),
    ).rejects.toThrow('No tiene permisos para acceder');
  });

  it('paciente puede consultar su propia historia resolviendo usuarioId → pacienteId', async () => {
    await repo.guardar(HistoriaClinica.abrir(pacienteId, ahora));
    identidad.registrarPaciente('usuario-paciente-1', pacienteId);

    const handler = new ConsultarHistoriaHandler(repo, identidad);
    const resultado = await handler.ejecutar(
      new ConsultarHistoriaQuery(pacienteId, {
        id: 'usuario-paciente-1',
        rol: 'PACIENTE',
      }),
    );

    expect(resultado.pacienteId).toBe(pacienteId);
  });
});
