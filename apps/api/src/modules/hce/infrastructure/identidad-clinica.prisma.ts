import { Injectable } from '@nestjs/common';
import { PrismaService } from '../../../building-blocks/infrastructure/prisma/prisma.service';
import type { IdentidadClinicaPort } from '../application/ports/identidad-clinica.port';

@Injectable()
export class IdentidadClinicaPrisma implements IdentidadClinicaPort {
  constructor(private readonly prisma: PrismaService) {}

  async buscarPacienteIdPorUsuarioId(usuarioId: string): Promise<string | null> {
    const paciente = await this.prisma.paciente.findUnique({
      where: { usuarioId },
      select: { id: true },
    });
    return paciente?.id ?? null;
  }

  async buscarMedicoIdPorUsuarioId(usuarioId: string): Promise<string | null> {
    const medico = await this.prisma.medico.findUnique({
      where: { usuarioId },
      select: { id: true },
    });
    return medico?.id ?? null;
  }

  async existePaciente(pacienteId: string): Promise<boolean> {
    const paciente = await this.prisma.paciente.findUnique({
      where: { id: pacienteId },
      select: { id: true },
    });
    return Boolean(paciente);
  }
}
