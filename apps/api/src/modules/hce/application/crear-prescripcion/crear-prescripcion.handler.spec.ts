import { Prohibido } from '../../../../building-blocks/domain';
import { EventBusEnMemoria, RelojFijo } from '../../../../building-blocks/testing';
import { InternacionNoActiva, ReferenciaAjenaAlPaciente } from '../../domain/errores';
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
        new CrearPrescripcionCommand(
          pacienteId,
          'usuario-sin-medico',
          'Loratadina',
          '10 mg',
          24,
          10,
        ),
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
        new CrearPrescripcionCommand(pacienteId, usuarioMedicoId, 'Penicilina G', '1000 UI', 12, 7),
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

  describe('con internación', () => {
    const prescribirEn = async (internacionId: string) => {
      await repo.guardar(HistoriaClinica.abrir(pacienteId, ahora));
      return new CrearPrescripcionHandler(repo, identidad, bus, reloj).ejecutar(
        new CrearPrescripcionCommand(
          pacienteId,
          usuarioMedicoId,
          'Loratadina',
          '10 mg',
          24,
          10,
          undefined,
          internacionId,
        ),
      );
    };

    beforeEach(() => {
      identidad.registrarInternacion('propia', { pacienteId, activa: true });
      identidad.registrarInternacion('finalizada', { pacienteId, activa: false });
      identidad.registrarInternacion('ajena', { pacienteId: 'otro-paciente', activa: true });
    });

    it('debería prescribir para una internación activa del paciente', async () => {
      await expect(prescribirEn('propia')).resolves.toHaveProperty('id');
      expect(bus.publicados).toHaveLength(1);
    });

    it.each(['ajena', 'inexistente'])('debería rechazar una internación %s', async (id) => {
      await expect(prescribirEn(id)).rejects.toThrow(ReferenciaAjenaAlPaciente);
      expect(bus.publicados).toHaveLength(0);
    });

    it('debería rechazar una internación finalizada', async () => {
      await expect(prescribirEn('finalizada')).rejects.toThrow(InternacionNoActiva);
      expect(bus.publicados).toHaveLength(0);
    });
  });
});
