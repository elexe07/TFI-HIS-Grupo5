import { Prohibido } from '../../../../building-blocks/domain';
import { EventBusEnMemoria, RelojFijo } from '../../../../building-blocks/testing';
import { ReferenciaAjenaAlPaciente } from '../../domain/errores';
import { HistoriaClinica } from '../../domain/historia-clinica';
import { HistoriaClinicaRepositoryEnMemoria, IdentidadClinicaEnMemoria } from '../../testing';
import { RegistrarEvolucionCommand } from './registrar-evolucion.command';
import { RegistrarEvolucionHandler } from './registrar-evolucion.handler';

describe('HCE-02: Registrar evolución (inmutable, emite EvolucionRegistrada)', () => {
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
    identidad.registrarTurno('turno-1', pacienteId);
    identidad.registrarTurno('turno-ajeno', 'otro-paciente');
    identidad.registrarInternacion('internacion-ajena', {
      pacienteId: 'otro-paciente',
      activa: true,
    });
    bus = new EventBusEnMemoria();
    reloj = new RelojFijo(ahora);
  });

  it('debería rechazar si el usuario no tiene perfil médico vinculado', async () => {
    const handler = new RegistrarEvolucionHandler(repo, identidad, bus, reloj);
    await expect(
      handler.ejecutar(
        new RegistrarEvolucionCommand(pacienteId, 'usuario-sin-medico', 'Dolor', 'Cefalea'),
      ),
    ).rejects.toThrow(Prohibido);
  });

  it('debería registrar la evolución y emitir el evento para Facturación', async () => {
    await repo.guardar(HistoriaClinica.abrir(pacienteId, ahora));

    const handler = new RegistrarEvolucionHandler(repo, identidad, bus, reloj);
    const res = await handler.ejecutar(
      new RegistrarEvolucionCommand(
        pacienteId,
        usuarioMedicoId,
        'Dolor de cabeza agudo',
        'Cefalea tensional',
        'Reposo e hidratación',
        'turno-1',
      ),
    );

    expect(res.id).toBeDefined();
    expect(bus.publicados).toHaveLength(1);
    expect(bus.publicados[0]?.nombre).toBe('hce.evolucion-registrada');
  });

  it.each([
    ['turno', 'turno-ajeno', undefined],
    ['internación', undefined, 'internacion-ajena'],
  ])('debería rechazar un %s de otro paciente', async (_caso, turnoId, internacionId) => {
    await repo.guardar(HistoriaClinica.abrir(pacienteId, ahora));

    await expect(
      new RegistrarEvolucionHandler(repo, identidad, bus, reloj).ejecutar(
        new RegistrarEvolucionCommand(
          pacienteId,
          usuarioMedicoId,
          'Control',
          'Sin novedades',
          undefined,
          turnoId,
          internacionId,
        ),
      ),
    ).rejects.toThrow(ReferenciaAjenaAlPaciente);
    expect(bus.publicados).toHaveLength(0);
  });
});
