import { Injectable } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { generarId } from '../../../building-blocks/domain';
import { PrismaService } from '../../../building-blocks/infrastructure/prisma/prisma.service';
import { Alergia, type SeveridadAlergia } from '../domain/alergia';
import { AntecedenteFamiliar } from '../domain/antecedente-familiar';
import { AlergiaDuplicada } from '../domain/errores';
import { Estudio, type TipoEstudio } from '../domain/estudio';
import { Evolucion } from '../domain/evolucion';
import { Prescripcion, type EstadoPrescripcion } from '../domain/prescripcion';
import { HistoriaClinica } from '../domain/historia-clinica';
import type { HistoriaClinicaRepository } from '../domain/historia-clinica.repository';

const CON_DETALLES = {
  alergias: true,
  antecedentes: true,
  evoluciones: { orderBy: { registradoEn: 'desc' as const } },
  prescripciones: true,
  estudios: true,
} as const;

type FilaHistoria = Prisma.HistoriaClinicaGetPayload<{ include: typeof CON_DETALLES }>;

@Injectable()
export class HistoriaClinicaRepositoryPrisma implements HistoriaClinicaRepository {
  constructor(private readonly prisma: PrismaService) {}

  async guardar(historia: HistoriaClinica): Promise<void> {
    try {
      await this.prisma.$transaction(async (tx) => {
        // Upsert de la historia raíz
        await tx.historiaClinica.upsert({
          where: { pacienteId: historia.pacienteId },
          create: {
            id: historia.id,
            pacienteId: historia.pacienteId,
            origenEventoId: historia.origenEventoId ?? generarId(),
            createdAt: historia.creadoEn,
          },
          update: {},
        });

        // 1. Alergias
        for (const a of historia.alergias) {
          await tx.alergia.upsert({
            where: { id: a.id },
            create: {
              id: a.id,
              historiaId: historia.id,
              sustancia: a.sustancia,
              severidad: a.severidad,
              registradoEn: a.registradoEn,
              registradoPor: a.registradoPor,
            },
            update: {},
          });
        }

        // 2. Antecedentes (inmutables)
        for (const ant of historia.antecedentes) {
          await tx.antecedenteFamiliar.upsert({
            where: { id: ant.id },
            create: {
              id: ant.id,
              historiaId: historia.id,
              parentesco: ant.parentesco,
              condicion: ant.condicion,
              registradoEn: ant.registradoEn,
              registradoPor: ant.registradoPor,
            },
            update: {},
          });
        }

        // 3. Evoluciones (inmutables: sólo create)
        for (const evo of historia.evoluciones) {
          await tx.evolucion.upsert({
            where: { id: evo.id },
            create: {
              id: evo.id,
              historiaId: historia.id,
              medicoId: evo.medicoId,
              motivo: evo.motivo,
              diagnostico: evo.diagnostico,
              tratamiento: evo.tratamiento,
              registradoEn: evo.registradoEn,
              turnoId: evo.turnoId,
              internacionId: evo.internacionId,
            },
            update: {},
          });
        }

        // 4. Prescripciones
        for (const p of historia.prescripciones) {
          await tx.prescripcion.upsert({
            where: { id: p.id },
            create: {
              id: p.id,
              historiaId: historia.id,
              medicoId: p.medicoId,
              medicamento: p.medicamento,
              dosis: p.dosis,
              frecuenciaHoras: p.frecuenciaHoras,
              duracionDias: p.duracionDias,
              estado: p.estado,
              createdAt: p.creadoEn,
              evolucionId: p.evolucionId,
              internacionId: p.internacionId,
            },
            update: {
              estado: p.estado,
            },
          });
        }

        // 5. Estudios
        for (const est of historia.estudios) {
          await tx.estudio.upsert({
            where: { id: est.id },
            create: {
              id: est.id,
              historiaId: historia.id,
              tipo: est.tipo,
              descripcion: est.descripcion,
              fecha: est.fecha,
              registradoPor: est.registradoPor,
              resultado: est.resultado,
              createdAt: est.creadoEn,
            },
            update: {
              resultado: est.resultado,
            },
          });
        }
      });
    } catch (error) {
      if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002') {
        throw new AlergiaDuplicada('la sustancia indicada');
      }
      throw error;
    }
  }

  async buscarPorId(id: string): Promise<HistoriaClinica | null> {
    const fila = await this.prisma.historiaClinica.findUnique({
      where: { id },
      include: CON_DETALLES,
    });
    return fila ? aDominio(fila) : null;
  }

  async buscarPorPacienteId(pacienteId: string): Promise<HistoriaClinica | null> {
    const fila = await this.prisma.historiaClinica.findUnique({
      where: { pacienteId },
      include: CON_DETALLES,
    });
    return fila ? aDominio(fila) : null;
  }

  async buscarPorOrigenEventoId(origenEventoId: string): Promise<HistoriaClinica | null> {
    const fila = await this.prisma.historiaClinica.findUnique({
      where: { origenEventoId },
      include: CON_DETALLES,
    });
    return fila ? aDominio(fila) : null;
  }

  async obtenerTriajesPorPaciente(pacienteId: string) {
    return this.prisma.triaje.findMany({
      where: { pacienteId },
      orderBy: { llegadaEn: 'desc' },
      select: {
        id: true,
        nivel: true,
        motivo: true,
        estado: true,
        llegadaEn: true,
      },
    });
  }
}

function aDominio(fila: FilaHistoria): HistoriaClinica {
  return HistoriaClinica.reconstituir(
    fila.id,
    fila.pacienteId,
    fila.createdAt,
    fila.origenEventoId ?? undefined,
    fila.alergias.map((a) =>
      Alergia.reconstituir(
        a.id,
        a.sustancia,
        a.severidad as SeveridadAlergia,
        a.registradoEn,
        a.registradoPor,
      ),
    ),
    fila.antecedentes.map((ant) =>
      AntecedenteFamiliar.reconstituir(
        ant.id,
        ant.parentesco,
        ant.condicion,
        ant.registradoEn,
        ant.registradoPor,
      ),
    ),
    fila.evoluciones.map((e) =>
      Evolucion.reconstituir(
        e.id,
        e.medicoId,
        e.motivo,
        e.diagnostico,
        e.registradoEn,
        e.tratamiento ?? undefined,
        e.turnoId ?? undefined,
        e.internacionId ?? undefined,
      ),
    ),
    fila.prescripciones.map((p) =>
      Prescripcion.reconstituir(
        p.id,
        p.medicoId,
        p.medicamento,
        p.dosis,
        p.frecuenciaHoras,
        p.duracionDias,
        p.estado as EstadoPrescripcion,
        p.createdAt,
        p.evolucionId ?? undefined,
        p.internacionId ?? undefined,
      ),
    ),
    fila.estudios.map((est) =>
      Estudio.reconstituir(
        est.id,
        est.tipo as TipoEstudio,
        est.descripcion,
        est.fecha,
        est.registradoPor,
        est.createdAt,
        est.resultado ?? undefined,
      ),
    ),
  );
}
