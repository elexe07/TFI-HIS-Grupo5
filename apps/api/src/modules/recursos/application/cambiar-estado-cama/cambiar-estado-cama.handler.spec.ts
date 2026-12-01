import {
  Cama,
  CamaConInternacionActiva,
  CamaNoEncontrada,
  EstadoCama,
  Internacion,
  OcupacionManualNoPermitida,
  TransicionDeCamaInvalida,
} from '../../domain';
import { CamaRepositoryEnMemoria, InternacionRepositoryEnMemoria } from '../../testing';
import { CambiarEstadoCamaCommand } from './cambiar-estado-cama.command';
import { CambiarEstadoCamaHandler } from './cambiar-estado-cama.handler';

describe('CambiarEstadoCamaHandler (REC-03)', () => {
  let camas: CamaRepositoryEnMemoria;
  let internaciones: InternacionRepositoryEnMemoria;
  let handler: CambiarEstadoCamaHandler;

  const camaId = '11111111-1111-1111-1111-111111111111';
  const habitacionId = '22222222-2222-2222-2222-222222222222';

  beforeEach(() => {
    camas = new CamaRepositoryEnMemoria();
    internaciones = new InternacionRepositoryEnMemoria();
    handler = new CambiarEstadoCamaHandler(camas, internaciones);
  });

  it('permite limpiar una cama en estado EN_LIMPIEZA pasando a LIBRE', async () => {
    await camas.guardar(
      Cama.reconstituir({
        id: camaId,
        habitacionId,
        codigo: 'G-1A',
        estado: EstadoCama.EN_LIMPIEZA,
      }),
    );

    const dto = await handler.ejecutar(
      new CambiarEstadoCamaCommand({ camaId, nuevoEstado: EstadoCama.LIBRE }),
    );

    expect(dto.estado).toBe(EstadoCama.LIBRE);
    const guardada = await camas.buscarPorId(camaId);
    expect(guardada?.estado).toBe(EstadoCama.LIBRE);
  });

  it('permite bloquear una cama en estado LIBRE pasando a BLOQUEADA', async () => {
    await camas.guardar(
      Cama.reconstituir({
        id: camaId,
        habitacionId,
        codigo: 'G-1A',
        estado: EstadoCama.LIBRE,
      }),
    );

    const dto = await handler.ejecutar(
      new CambiarEstadoCamaCommand({ camaId, nuevoEstado: EstadoCama.BLOQUEADA }),
    );

    expect(dto.estado).toBe(EstadoCama.BLOQUEADA);
    const guardada = await camas.buscarPorId(camaId);
    expect(guardada?.estado).toBe(EstadoCama.BLOQUEADA);
  });

  it('falla con TransicionDeCamaInvalida si la transición es ilegal', async () => {
    await camas.guardar(
      Cama.reconstituir({
        id: camaId,
        habitacionId,
        codigo: 'G-1A',
        estado: EstadoCama.OCUPADA,
      }),
    );

    await expect(
      handler.ejecutar(new CambiarEstadoCamaCommand({ camaId, nuevoEstado: EstadoCama.LIBRE })),
    ).rejects.toThrow(TransicionDeCamaInvalida);
  });

  it('no deja liberar una cama con una internación activa', async () => {
    await camas.guardar(
      Cama.reconstituir({ id: camaId, habitacionId, codigo: 'G-1A', estado: EstadoCama.OCUPADA }),
    );
    await internaciones.guardar(
      Internacion.crear({
        pacienteId: '33333333-3333-3333-3333-333333333333',
        camaId,
        medicoId: '44444444-4444-4444-4444-444444444444',
        motivo: 'Observación',
      }),
    );

    await expect(
      handler.ejecutar(
        new CambiarEstadoCamaCommand({ camaId, nuevoEstado: EstadoCama.EN_LIMPIEZA }),
      ),
    ).rejects.toThrow(CamaConInternacionActiva);
    expect((await camas.buscarPorId(camaId))?.estado).toBe(EstadoCama.OCUPADA);
  });

  it('no deja marcar una cama como OCUPADA sin internar a un paciente', async () => {
    await camas.guardar(
      Cama.reconstituir({ id: camaId, habitacionId, codigo: 'G-1A', estado: EstadoCama.LIBRE }),
    );

    await expect(
      handler.ejecutar(new CambiarEstadoCamaCommand({ camaId, nuevoEstado: EstadoCama.OCUPADA })),
    ).rejects.toThrow(OcupacionManualNoPermitida);
  });

  it('permite recuperar una cama OCUPADA que quedó sin internación', async () => {
    await camas.guardar(
      Cama.reconstituir({ id: camaId, habitacionId, codigo: 'G-1A', estado: EstadoCama.OCUPADA }),
    );

    const dto = await handler.ejecutar(
      new CambiarEstadoCamaCommand({ camaId, nuevoEstado: EstadoCama.EN_LIMPIEZA }),
    );

    expect(dto.estado).toBe(EstadoCama.EN_LIMPIEZA);
  });

  it('falla con CamaNoEncontrada si la cama no existe', async () => {
    await expect(
      handler.ejecutar(
        new CambiarEstadoCamaCommand({
          camaId: '99999999-9999-9999-9999-999999999999',
          nuevoEstado: EstadoCama.LIBRE,
        }),
      ),
    ).rejects.toThrow(CamaNoEncontrada);
  });
});
