import { EventBusEnMemoria, RelojFijo } from '../../../../building-blocks/testing';
import { PERMISOS } from '../../../iam/public';
import {
  PacienteYaExiste,
  UsuarioIamInvalido,
  UsuarioYaVinculado,
  VinculacionNoPermitida,
} from '../../domain/errores';
import { EVENTO_PACIENTE_REGISTRADO } from '../../domain/events/paciente-registrado';
import { Sexo, TipoDocumento } from '../../domain/tipos';
import { consultorUsuarioIamFalso } from '../../testing/consultor-usuario-iam.falso';
import { PacienteRepositoryEnMemoria } from '../../testing/paciente.repository.en-memoria';
import { RegistrarPacienteCommand } from './registrar-paciente.command';
import { RegistrarPacienteHandler } from './registrar-paciente.handler';

describe('RegistrarPacienteHandler (ADM-01)', () => {
  let repo: PacienteRepositoryEnMemoria;
  let bus: EventBusEnMemoria;
  let reloj: RelojFijo;
  let handler: RegistrarPacienteHandler;

  beforeEach(() => {
    repo = new PacienteRepositoryEnMemoria();
    bus = new EventBusEnMemoria();
    reloj = new RelojFijo(new Date('2026-10-23T10:00:00Z'));
    handler = new RegistrarPacienteHandler(
      repo,
      bus,
      reloj,
      consultorUsuarioIamFalso({
        'usuario-1': { rol: 'PACIENTE' },
        'usuario-2': { rol: 'PACIENTE' },
        'usuario-medico': { rol: 'MEDICO' },
        'usuario-inactivo': { rol: 'PACIENTE', activo: false },
      }),
    );
  });

  const permisosAdmin = [PERMISOS.PACIENTES_REGISTRAR, PERMISOS.USUARIOS_GESTIONAR];

  const datosValidos = {
    tipoDocumento: TipoDocumento.DNI,
    numeroDocumento: '40123456',
    nombre: 'Laura',
    apellido: 'Martínez',
    fechaNacimiento: '1995-03-20',
    sexo: Sexo.F,
    telefono: '1133445566',
    email: 'laura@test.com',
    obraSocialCodigo: 'OSDE',
    numeroAfiliado: '778899',
  };

  it('debería registrar un paciente y publicar PacienteRegistrado', async () => {
    const res = await handler.ejecutar(new RegistrarPacienteCommand(datosValidos));

    expect(res.id).toBeDefined();
    expect(res.nombre).toBe('Laura');
    expect(res.apellido).toBe('Martínez');
    expect(res.numeroDocumento).toBe('40123456');
    expect(res.tipoDocumento).toBe(TipoDocumento.DNI);

    const guardado = await repo.buscarPorId(res.id);
    expect(guardado).not.toBeNull();
    expect(guardado?.documento.numero).toBe('40123456');

    expect(bus.nombres()).toEqual([EVENTO_PACIENTE_REGISTRADO]);
  });

  it('debería fallar si el documento ya está registrado para ese tipo', async () => {
    await handler.ejecutar(new RegistrarPacienteCommand(datosValidos));

    await expect(handler.ejecutar(new RegistrarPacienteCommand(datosValidos))).rejects.toThrow(
      PacienteYaExiste,
    );

    expect(bus.nombres()).toHaveLength(1); // No publica segundo evento
  });

  it('registra la ficha ya vinculada al usuario del portal', async () => {
    const res = await handler.ejecutar(
      new RegistrarPacienteCommand({ ...datosValidos, usuarioId: 'usuario-1' }, permisosAdmin),
    );

    expect(res.usuarioId).toBe('usuario-1');
  });

  it('quien solo puede registrar pacientes no puede vincular un usuario en el alta', async () => {
    await expect(
      handler.ejecutar(
        new RegistrarPacienteCommand({ ...datosValidos, usuarioId: 'usuario-1' }, [
          PERMISOS.PACIENTES_REGISTRAR,
        ]),
      ),
    ).rejects.toThrow(VinculacionNoPermitida);
    expect(bus.nombres()).toHaveLength(0);
  });

  it('un usuario del portal no puede quedar vinculado a dos fichas', async () => {
    await handler.ejecutar(
      new RegistrarPacienteCommand({ ...datosValidos, usuarioId: 'usuario-1' }, permisosAdmin),
    );

    await expect(
      handler.ejecutar(
        new RegistrarPacienteCommand(
          { ...datosValidos, numeroDocumento: '40999888', usuarioId: 'usuario-1' },
          permisosAdmin,
        ),
      ),
    ).rejects.toThrow(UsuarioYaVinculado);
  });

  it.each(['usuario-medico', 'usuario-inactivo', 'inexistente'])(
    'rechaza un usuario que no es un PACIENTE activo en IAM (%s)',
    async (usuarioId) => {
      await expect(
        handler.ejecutar(
          new RegistrarPacienteCommand({ ...datosValidos, usuarioId }, permisosAdmin),
        ),
      ).rejects.toThrow(UsuarioIamInvalido);
      expect(bus.nombres()).toHaveLength(0);
    },
  );
});
