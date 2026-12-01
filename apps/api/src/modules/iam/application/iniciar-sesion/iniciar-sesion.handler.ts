import { Inject, Injectable } from '@nestjs/common';
import type { CasoDeUso } from '../../../../building-blocks/application';
import { Email } from '../../domain/email';
import { CredencialesInvalidas, DemasiadosIntentos } from '../../domain/errores';
import { PASSWORD_HASHER, type PasswordHasher } from '../../domain/password-hasher';
import type { Usuario } from '../../domain/usuario';
import { USUARIO_REPOSITORY, type UsuarioRepository } from '../../domain/usuario.repository';
import { LIMITADOR_DE_INTENTOS, type LimitadorDeIntentos } from '../ports/limitador-de-intentos';
import { TOKENS, type Tokens } from '../ports/tokens';
import { aUsuarioAutenticado } from '../usuario.dto';
import type { IniciarSesionCommand, SesionIniciada } from './iniciar-sesion.command';

/** IAM-02. Cualquier falla (email, password, inactivo) devuelve el mismo error: no damos pistas. */
@Injectable()
export class IniciarSesionHandler implements CasoDeUso<IniciarSesionCommand, SesionIniciada> {
  // eslint-disable-next-line max-params -- inyección de dependencias
  constructor(
    @Inject(USUARIO_REPOSITORY) private readonly usuarios: UsuarioRepository,
    @Inject(PASSWORD_HASHER) private readonly hasher: PasswordHasher,
    @Inject(TOKENS) private readonly tokens: Tokens,
    @Inject(LIMITADOR_DE_INTENTOS) private readonly limitador: LimitadorDeIntentos,
  ) {}

  async ejecutar(command: IniciarSesionCommand): Promise<SesionIniciada> {
    // La clave incluye la IP para que nadie pueda bloquear la cuenta de otra persona desde afuera.
    const clave = `${command.origen}|${command.email.trim().toLowerCase()}`;
    if (!this.limitador.registrar(clave)) throw new DemasiadosIntentos();

    const usuario = await this.buscar(command.email);
    if (!usuario?.puedeIniciarSesion) throw new CredencialesInvalidas();

    const coincide = await this.hasher.verificar(command.password, usuario.passwordHash);
    if (!coincide) throw new CredencialesInvalidas();
    this.limitador.limpiar(clave);

    const autenticado = aUsuarioAutenticado(usuario);
    return { token: await this.tokens.emitir(autenticado), usuario: autenticado };
  }

  private async buscar(email: string): Promise<Usuario | null> {
    try {
      return await this.usuarios.buscarPorEmail(Email.crear(email));
    } catch {
      return null; // email mal formado → mismas credenciales inválidas
    }
  }
}
