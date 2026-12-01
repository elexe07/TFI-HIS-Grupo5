import { randomUUID } from 'node:crypto';
import type { INestApplication } from '@nestjs/common';
import request from 'supertest';
import { ADMIN, crearAppDePrueba, loguear } from './app-de-prueba';

describe('Facturación (e2e)', () => {
  let app: INestApplication;
  let tokenAdmin: string;
  let tokenMedico: string;
  let tokenRecepcionista: string;

  const http = () => request(app.getHttpServer());

  beforeAll(async () => {
    app = await crearAppDePrueba();
    tokenAdmin = await loguear(app, ADMIN.email, ADMIN.password);

    const sufijo = Date.now();
    const medico = {
      email: `med-fac-${sufijo}@his.local`,
      password: 'Clave1234!',
      nombre: 'Medico Fact Test',
      rol: 'MEDICO',
    };
    const recepcionista = {
      email: `recep-fac-${sufijo}@his.local`,
      password: 'Clave1234!',
      nombre: 'Recepcionista Fact Test',
      rol: 'RECEPCIONISTA',
    };

    await http()
      .post('/api/usuarios')
      .set('Authorization', `Bearer ${tokenAdmin}`)
      .send(medico)
      .expect(201);

    await http()
      .post('/api/usuarios')
      .set('Authorization', `Bearer ${tokenAdmin}`)
      .send(recepcionista)
      .expect(201);

    tokenMedico = await loguear(app, medico.email, medico.password);
    tokenRecepcionista = await loguear(app, recepcionista.email, recepcionista.password);
  });

  afterAll(() => app.close());

  describe('seguridad y permisos', () => {
    it('sin token → 401 TOKEN_INVALIDO', async () => {
      const res = await http().get('/api/cuentas').expect(401);
      expect(res.body).toMatchObject({ codigo: 'TOKEN_INVALIDO' });
    });

    it('GET /api/reportes/facturacion sin token → 401', async () => {
      await http()
        .get('/api/reportes/facturacion?desde=2026-10-01T00:00:00Z&hasta=2026-10-31T23:59:59Z')
        .expect(401);
    });

    it('MEDICO no puede acceder a cuentas, cobertura, tarifas, obras sociales ni reportes (403)', async () => {
      await http().get('/api/cuentas').set('Authorization', `Bearer ${tokenMedico}`).expect(403);
      await http()
        .get('/api/obras-sociales')
        .set('Authorization', `Bearer ${tokenMedico}`)
        .expect(403);
      await http().get('/api/tarifas').set('Authorization', `Bearer ${tokenMedico}`).expect(403);
      await http()
        .post('/api/cobertura/validar')
        .set('Authorization', `Bearer ${tokenMedico}`)
        .send({ pacienteId: randomUUID(), codigoObraSocial: 'OSDE', numeroAfiliado: '123' })
        .expect(403);
      await http()
        .get('/api/reportes/ocupacion')
        .set('Authorization', `Bearer ${tokenMedico}`)
        .expect(403);
    });

    it('RECEPCIONISTA puede consultar obras sociales/tarifas pero no reportes (403)', async () => {
      await http()
        .get('/api/obras-sociales')
        .set('Authorization', `Bearer ${tokenRecepcionista}`)
        .expect(200);
      await http()
        .get('/api/tarifas')
        .set('Authorization', `Bearer ${tokenRecepcionista}`)
        .expect(200);
      await http()
        .get('/api/reportes/ocupacion')
        .set('Authorization', `Bearer ${tokenRecepcionista}`)
        .expect(403);
    });
  });

  describe('validar cobertura (FAC-04)', () => {
    it('rechaza numeroAfiliado compuesto solo por espacios (400)', async () => {
      await http()
        .post('/api/cobertura/validar')
        .set('Authorization', `Bearer ${tokenAdmin}`)
        .send({
          pacienteId: randomUUID(),
          codigoObraSocial: 'OSDE',
          numeroAfiliado: '   ',
        })
        .expect(400);
    });
    it('valida cobertura OSDE correctamente con token de administrador', async () => {
      const res = await http()
        .post('/api/cobertura/validar')
        .set('Authorization', `Bearer ${tokenAdmin}`)
        .send({
          pacienteId: randomUUID(),
          codigoObraSocial: 'OSDE',
          numeroAfiliado: '123456789',
        })
        .expect(200);

      expect(res.body).toMatchObject({
        aprobada: true,
        porcentajeCobertura: 80,
      });
    });

    it('rechaza afiliado inhabilitado', async () => {
      const res = await http()
        .post('/api/cobertura/validar')
        .set('Authorization', `Bearer ${tokenAdmin}`)
        .send({
          pacienteId: randomUUID(),
          codigoObraSocial: 'OSDE',
          numeroAfiliado: 'RECHAZADO-01',
        })
        .expect(200);

      expect(res.body).toMatchObject({
        aprobada: false,
        porcentajeCobertura: 0,
      });
    });
  });

  describe('reportes (FAC-06, FAC-07)', () => {
    it('obtiene reporte de ocupación hospitalaria', async () => {
      const res = await http()
        .get('/api/reportes/ocupacion')
        .set('Authorization', `Bearer ${tokenAdmin}`)
        .expect(200);

      expect(res.body).toHaveProperty('totalCamas');
      expect(res.body).toHaveProperty('porcentajeOcupacion');
    });

    it('obtiene reporte de facturación por período', async () => {
      const res = await http()
        .get('/api/reportes/facturacion?desde=2026-10-01T00:00:00Z&hasta=2026-10-31T23:59:59Z')
        .set('Authorization', `Bearer ${tokenAdmin}`)
        .expect(200);

      expect(res.body).toHaveProperty('granTotal');
      expect(res.body).toHaveProperty('items');
      expect(Array.isArray(res.body.items)).toBe(true);
    });
  });
});
