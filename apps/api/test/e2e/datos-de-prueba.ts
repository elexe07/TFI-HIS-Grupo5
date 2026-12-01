import { randomInt, randomUUID } from 'node:crypto';
import type { INestApplication } from '@nestjs/common';
import request from 'supertest';
import { loguear } from './app-de-prueba';

const PASSWORD = 'Clave1234!';

export interface UsuarioDePrueba {
  id: string;
  token: string;
}

export interface InternacionDePrueba {
  id: string;
  camaId: string;
}

/** Arma por HTTP los datos que necesitan los e2e, con los mismos endpoints que usa la aplicación. */
export class DatosDePrueba {
  constructor(
    private readonly app: INestApplication,
    private readonly tokenAdmin: string,
  ) {}

  async usuario(rol: string): Promise<UsuarioDePrueba> {
    const email = `${rol.toLowerCase()}-${randomUUID()}@his.local`;
    const res = await this.post('/api/usuarios', { email, nombre: rol, password: PASSWORD, rol });
    return { id: res.id, token: await loguear(this.app, email, PASSWORD) };
  }

  /** Usuario MEDICO con su ficha de médico. */
  async medico(): Promise<UsuarioDePrueba & { medicoId: string }> {
    const usuario = await this.usuario('MEDICO');
    const ficha = await this.post('/api/medicos', {
      usuarioId: usuario.id,
      matricula: `MN-${randomUUID().slice(0, 12)}`,
      nombre: 'Médico',
      apellido: 'De Prueba',
      especialidad: 'Clínica',
    });
    return { ...usuario, medicoId: ficha.id };
  }

  async paciente(): Promise<string> {
    return (await this.post('/api/pacientes', this.datosDePaciente())).id;
  }

  datosDePaciente() {
    return {
      tipoDocumento: 'DNI',
      numeroDocumento: String(randomInt(10_000_000, 99_999_999)),
      nombre: 'Paciente',
      apellido: 'De Prueba',
      fechaNacimiento: '1990-01-01',
      sexo: 'F',
    };
  }

  async internar(pacienteId: string, medicoId: string): Promise<InternacionDePrueba> {
    const mapa = await this.http().get('/api/camas/mapa').set(this.auth()).expect(200);
    const camas = (mapa.body.habitaciones as { camas: { id: string; estado: string }[] }[]).flatMap(
      (h) => h.camas,
    );
    const libre = camas.find((c) => c.estado === 'LIBRE');
    if (!libre) throw new Error('No hay camas libres para el e2e');

    const internacion = await this.post('/api/internaciones', {
      pacienteId,
      medicoId,
      camaId: libre.id,
      motivo: 'Observación',
    });
    return { id: internacion.id, camaId: libre.id };
  }

  /** Da el alta y deja la cama libre, para no agotar las camas del seed entre corridas. */
  async liberar({ id, camaId }: InternacionDePrueba): Promise<void> {
    await this.http().post(`/api/internaciones/${id}/alta`).set(this.auth()).send({}).expect(200);
    await this.http()
      .patch(`/api/camas/${camaId}/estado`)
      .set(this.auth())
      .send({ estado: 'LIBRE' })
      .expect(200);
  }

  private async post(ruta: string, datos: object): Promise<{ id: string }> {
    const res = await this.http().post(ruta).set(this.auth()).send(datos).expect(201);
    return res.body as { id: string };
  }

  private auth() {
    return { Authorization: `Bearer ${this.tokenAdmin}` };
  }

  private http() {
    return request(this.app.getHttpServer());
  }
}
