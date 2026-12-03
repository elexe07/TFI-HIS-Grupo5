import { EstadoInternacion, Internacion, MedicoNoVinculado } from '../../domain';
import { DirectorioDeMedicosEnMemoria, InternacionRepositoryEnMemoria } from '../../testing';
import { ListarInternacionesHandler } from './listar-internaciones.handler';
import { ListarInternacionesQuery } from './listar-internaciones.query';

describe('ListarInternacionesHandler', () => {
  let internaciones: InternacionRepositoryEnMemoria;
  let handler: ListarInternacionesHandler;

  const internacion = (id: string, estado: EstadoInternacion, medicoId = 'medico-1'): Internacion =>
    Internacion.reconstituir({
      id,
      pacienteId: `paciente-${id}`,
      camaId: `cama-${id}`,
      medicoId,
      motivo: 'Observación',
      estado,
      ingresoEn: new Date('2026-10-20T10:00:00Z'),
      egresoEn: estado === EstadoInternacion.ALTA ? new Date('2026-10-22T10:00:00Z') : null,
    });

  beforeEach(async () => {
    internaciones = new InternacionRepositoryEnMemoria();
    const medicos = new DirectorioDeMedicosEnMemoria();
    medicos.registrar('usuario-medico-2', 'medico-2');
    handler = new ListarInternacionesHandler(internaciones, medicos);
    await internaciones.guardar(internacion('1', EstadoInternacion.ACTIVA));
    await internaciones.guardar(internacion('2', EstadoInternacion.ALTA));
    await internaciones.guardar(internacion('3', EstadoInternacion.ACTIVA, 'medico-2'));
  });

  it('sin filtro devuelve todas las internaciones', async () => {
    const lista = await handler.ejecutar(new ListarInternacionesQuery());

    expect(lista).toHaveLength(3);
  });

  it('filtra por estado', async () => {
    const lista = await handler.ejecutar(new ListarInternacionesQuery(EstadoInternacion.ACTIVA));

    expect(lista).toHaveLength(2);
    expect(lista.every((i) => i.estado === EstadoInternacion.ACTIVA)).toBe(true);
  });

  describe('cuando quien lista es un médico', () => {
    const comoMedico = (usuarioId: string) => ({ usuarioId, esPaciente: false, esMedico: true });

    it('solo devuelve sus propias internaciones', async () => {
      const lista = await handler.ejecutar(
        new ListarInternacionesQuery(undefined, comoMedico('usuario-medico-2')),
      );

      expect(lista.map((i) => i.id)).toEqual(['3']);
    });

    it('falla con MedicoNoVinculado si el usuario no tiene perfil médico', async () => {
      await expect(
        handler.ejecutar(new ListarInternacionesQuery(undefined, comoMedico('sin-perfil'))),
      ).rejects.toThrow(MedicoNoVinculado);
    });
  });
});
