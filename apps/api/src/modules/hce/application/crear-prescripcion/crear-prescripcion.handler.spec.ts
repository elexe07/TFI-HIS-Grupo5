import { Prohibido } from '../../../../building-blocks/domain';
import { EventBusEnMemoria, RelojFijo } from '../../../../building-blocks/testing';
import { HistoriaClinica } from '../../domain/historia-clinica';
import { HistoriaClinicaRepositoryEnMemoria, IdentidadClinicaEnMemoria } from '../../testing';
import { CrearPrescripcionCommand } from './crear-prescripcion.command';
import { CrearPrescripcionHandler } from './crear-prescripcion.handler';

describe('HCE-05: Crear prescripción (bloquea si hay alergia)', () => {
  const pacienteId = 'paciente-uuid-1';
  const usuarioMedicoId = 'usuario-medico-uuid-1';
  const medicoId = 'medico-uuid-1';
  const ahora = new Date('2026-11-04T10:00:00Z');

  let repo: HistoriaClinicaRepositoryEnMemoria;
  let identidad: IdentidadClinicaEnMemoria;
  let bus: EventBusEnMemoria;
  let reloj: RelojFijo;

  beforeEach(() => {
    repo = new HistoriaClinicaRepositoryEnMemoria();
    identidad = new IdentidadClinicaEnMemoria();
    identidad.registrarMedico(usuarioMedicoId, medicoId);
    bus = new EventBusEnMemoria();
    reloj = new RelojFijo(ahora);
  });

  it('debería rechazar si el usuario no tiene perfil médico vinculado', async () => {
    const handler = new CrearPrescripcionHandler(repo, identidad, bus, reloj);
    await expect(
      handler.ejecutar(
        new CrearPrescripcionCommand(pacienteId, 'usuario-sin-medico', 'Loratadina', '10 mg', 24, 10),
      ),
    ).rejects.toThrow(Prohibido);
  });

  it('debería bloquear si el paciente es alérgico', async () => {
    const historia = HistoriaClinica.abrir(pacienteId, ahora);
    historia.registrarAlergia('Penicilina', 'GRAVE', ahora, medicoId);
    await repo.guardar(historia);

    const handler = new CrearPrescripcionHandler(repo, identidad, bus, reloj);

    await expect(
      handler.ejecutar(
        new CrearPrescripcionCommand(
          pacienteId,
          usuarioMedicoId,
          'Penicilina G',
          '1000 UI',
          12,
          7,
        ),
      ),
    ).rejects.toThrow('el paciente presenta alergia');
  });

  it('debería permitir prescribir si no es alérgico y emitir PrescripcionCreada', async () => {
    await repo.guardar(HistoriaClinica.abrir(pacienteId, ahora));

    const handler = new CrearPrescripcionHandler(repo, identidad, bus, reloj);
    const res = await handler.ejecutar(
      new CrearPrescripcionCommand(pacienteId, usuarioMedicoId, 'Loratadina', '10 mg', 24, 10),
    );

    expect(res.id).toBeDefined();
    expect(bus.publicados).toHaveLength(1);
    expect(bus.publicados[0]?.nombre).toBe('hce.prescripcion-creada');
  });
});
