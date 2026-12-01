import type { INestApplication } from '@nestjs/common';
import request from 'supertest';
import { ADMIN, crearAppDePrueba, loguear } from './app-de-prueba';
import { DatosDePrueba, type InternacionDePrueba, type UsuarioDePrueba } from './datos-de-prueba';

describe('Permisos y datos ajenos (e2e)', () => {
  let app: INestApplication;
  let datos: DatosDePrueba;
  let tokenAdmin: string;
  let medico: UsuarioDePrueba & { medicoId: string };
  let enfermero: UsuarioDePrueba;
  let recepcionista: UsuarioDePrueba;
  let pacienteId: string;
  let otroPacienteId: string;
  let internacionAjena: InternacionDePrueba;

  const http = () => request(app.getHttpServer());
  const auth = (token: string) => ({ Authorization: `Bearer ${token}` });

  beforeAll(async () => {
    app = await crearAppDePrueba();
    tokenAdmin = await loguear(app, ADMIN.email, ADMIN.password);
    datos = new DatosDePrueba(app, tokenAdmin);
    medico = await datos.medico();
    enfermero = await datos.usuario('ENFERMERO');
    recepcionista = await datos.usuario('RECEPCIONISTA');
    pacienteId = await datos.paciente();
    otroPacienteId = await datos.paciente();
    internacionAjena = await datos.internar(otroPacienteId, medico.medicoId);
  });

  afterAll(async () => {
    await datos.liberar(internacionAjena);
    await app.close();
  });

  describe('administrador', () => {
    it('no accede a datos clínicos ni de enfermería', async () => {
      const historia = `/api/pacientes/${pacienteId}/historia`;
      const respuestas = [
        await http().get(historia).set(auth(tokenAdmin)),
        await http()
          .post(`${historia}/alergias`)
          .set(auth(tokenAdmin))
          .send({ sustancia: 'Ibuprofeno', severidad: 'GRAVE' }),
        await http()
          .post('/api/triajes')
          .set(auth(tokenAdmin))
          .send({ pacienteId, nivel: 'NARANJA', motivo: 'Control' }),
        await http().get(`/api/enfermeria/notas?pacienteId=${pacienteId}`).set(auth(tokenAdmin)),
      ];

      for (const res of respuestas) {
        expect(res.status).toBe(403);
        expect(res.body.codigo).toBe('PERMISO_FALTANTE');
      }
    });

    it('conserva los permisos que le da la matriz', async () => {
      await http().get('/api/usuarios').set(auth(tokenAdmin)).expect(200);
      await http().get('/api/insumos').set(auth(tokenAdmin)).expect(200);
      await http().get('/api/cuentas').set(auth(tokenAdmin)).expect(200);
    });
  });

  describe('historia clínica', () => {
    it('el médico la lee y un paciente no puede leer la de otro', async () => {
      const portal = await datos.usuario('PACIENTE');

      await http().get(`/api/pacientes/${pacienteId}/historia`).set(auth(medico.token)).expect(200);
      await http().get(`/api/pacientes/${pacienteId}/historia`).set(auth(portal.token)).expect(403);
    });

    it('rechaza prescripciones y evoluciones con la internación de otro paciente', async () => {
      const historia = `/api/pacientes/${pacienteId}/historia`;

      const prescripcion = await http()
        .post(`${historia}/prescripciones`)
        .set(auth(medico.token))
        .send({
          medicamento: 'Paracetamol',
          dosis: '500 mg',
          frecuenciaHoras: 8,
          duracionDias: 1,
          internacionId: internacionAjena.id,
        })
        .expect(400);
      expect(prescripcion.body.codigo).toBe('HCE_REFERENCIA_AJENA');

      const evolucion = await http()
        .post(`${historia}/evoluciones`)
        .set(auth(medico.token))
        .send({
          motivo: 'Control',
          diagnostico: 'Sin novedades',
          internacionId: internacionAjena.id,
        })
        .expect(400);
      expect(evolucion.body.codigo).toBe('HCE_REFERENCIA_AJENA');
    });
  });

  describe('vinculación de fichas con usuarios del portal', () => {
    it('la recepcionista no puede vincular, ni después ni en el alta', async () => {
      const portal = await datos.usuario('PACIENTE');

      const vinculacion = await http()
        .patch(`/api/pacientes/${pacienteId}/usuario`)
        .set(auth(recepcionista.token))
        .send({ usuarioId: portal.id })
        .expect(403);
      expect(vinculacion.body.codigo).toBe('PERMISO_FALTANTE');

      const alta = await http()
        .post('/api/pacientes')
        .set(auth(recepcionista.token))
        .send({ ...datos.datosDePaciente(), usuarioId: portal.id })
        .expect(403);
      expect(alta.body.codigo).toBe('VINCULACION_NO_PERMITIDA');
    });

    it('la recepcionista puede registrar pacientes sin usuario', async () => {
      await http()
        .post('/api/pacientes')
        .set(auth(recepcionista.token))
        .send(datos.datosDePaciente())
        .expect(201);
    });

    it('el administrador puede vincular y el paciente ve su historia', async () => {
      const portal = await datos.usuario('PACIENTE');
      const propioId = await datos.paciente();

      await http()
        .patch(`/api/pacientes/${propioId}/usuario`)
        .set(auth(tokenAdmin))
        .send({ usuarioId: portal.id })
        .expect(200);
      await http().get(`/api/pacientes/${propioId}/historia`).set(auth(portal.token)).expect(200);
    });
  });

  describe('enfermero', () => {
    it('no puede crear indicaciones por HTTP', async () => {
      await http()
        .post('/api/enfermeria/indicaciones/generar')
        .set(auth(enfermero.token))
        .send({})
        .expect(404);
    });

    it('no puede liberar una cama con una internación activa', async () => {
      const res = await http()
        .patch(`/api/camas/${internacionAjena.camaId}/estado`)
        .set(auth(enfermero.token))
        .send({ estado: 'EN_LIMPIEZA' })
        .expect(409);
      expect(res.body.codigo).toBe('CAMA_CON_INTERNACION_ACTIVA');
    });
  });
});
