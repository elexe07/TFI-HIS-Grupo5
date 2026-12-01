import { ErrorDeValidacion } from '../../../../building-blocks/domain';
import { RelojFijo } from '../../../../building-blocks/testing';
import { Cuenta } from '../../domain/cuenta';
import { TipoCuenta } from '../../domain/enums';
import { CuentaNoEncontrada, CuentaYaCerrada } from '../../domain/errores';
import {
  CuentaRepositoryEnMemoria,
  ObraSocialRepositoryEnMemoria,
  ValidadorDeCoberturaFalso,
} from '../../testing';
import { ValidarCoberturaHandler } from './validar-cobertura.handler';

describe('ValidarCoberturaHandler', () => {
  let handler: ValidarCoberturaHandler;
  let cuentaRepo: CuentaRepositoryEnMemoria;
  let obraSocialRepo: ObraSocialRepositoryEnMemoria;
  let validador: ValidadorDeCoberturaFalso;
  const reloj = new RelojFijo(new Date('2026-10-23T10:00:00Z'));

  beforeEach(() => {
    cuentaRepo = new CuentaRepositoryEnMemoria();
    obraSocialRepo = new ObraSocialRepositoryEnMemoria();
    validador = new ValidadorDeCoberturaFalso(obraSocialRepo);
    handler = new ValidarCoberturaHandler(validador, cuentaRepo, reloj);
  });

  it('debería aprobar la cobertura de una obra social válida y aplicar el porcentaje a la cuenta si se indica', async () => {
    const cuenta = Cuenta.abrir({
      pacienteId: 'pac-1',
      tipo: TipoCuenta.CONSULTA,
      referenciaId: 'ref-1',
    });
    await cuentaRepo.guardar(cuenta);

    const res = await handler.ejecutar({
      pacienteId: 'pac-1',
      codigoObraSocial: 'OSDE',
      numeroAfiliado: '123456789',
      cuentaId: cuenta.id,
    });

    expect(res.aprobada).toBe(true);
    expect(res.porcentajeCobertura).toBe(80);
    expect(res.cuentaActualizada).toBe(true);

    const cuentaActualizada = await cuentaRepo.buscarPorId(cuenta.id);
    expect(cuentaActualizada!.coberturaValidada).toBe(true);
    expect(cuentaActualizada!.porcentajeCobertura).toBe(80);
  });

  it('debería rechazar si el afiliado es inválido o figura rechazado', async () => {
    const res = await handler.ejecutar({
      pacienteId: 'pac-1',
      codigoObraSocial: 'OSDE',
      numeroAfiliado: 'RECHAZADO-01',
    });

    expect(res.aprobada).toBe(false);
    expect(res.porcentajeCobertura).toBe(0);
    expect(res.motivoRechazo).toBeDefined();
  });

  it('debería fallar si la cuenta indicada no existe', async () => {
    await expect(
      handler.ejecutar({
        pacienteId: 'pac-1',
        codigoObraSocial: 'OSDE',
        numeroAfiliado: '123456789',
        cuentaId: 'cuenta-inexistente',
      }),
    ).rejects.toThrow(CuentaNoEncontrada);
  });

  it('debería rechazar si la cuenta pertenece a otro paciente', async () => {
    const cuentaAjena = Cuenta.abrir({
      pacienteId: 'pac-2',
      tipo: TipoCuenta.CONSULTA,
      referenciaId: 'ref-ajena',
    });
    await cuentaRepo.guardar(cuentaAjena);

    await expect(
      handler.ejecutar({
        pacienteId: 'pac-1',
        codigoObraSocial: 'OSDE',
        numeroAfiliado: '123456789',
        cuentaId: cuentaAjena.id,
      }),
    ).rejects.toThrow(ErrorDeValidacion);
  });

  it('debería rechazar modificar cobertura si la cuenta está CERRADA', async () => {
    const cuentaCerrada = Cuenta.abrir({
      pacienteId: 'pac-1',
      tipo: TipoCuenta.CONSULTA,
      referenciaId: 'ref-cerrada',
    });
    cuentaCerrada.cerrar();
    await cuentaRepo.guardar(cuentaCerrada);

    await expect(
      handler.ejecutar({
        pacienteId: 'pac-1',
        codigoObraSocial: 'OSDE',
        numeroAfiliado: '123456789',
        cuentaId: cuentaCerrada.id,
      }),
    ).rejects.toThrow(CuentaYaCerrada);
  });
});
