import { Injectable } from '@nestjs/common';
import { PrismaService } from '../../../building-blocks/infrastructure/prisma/prisma.service';
import type { ConsultorDeOcupacion, ResumenOcupacion } from '../domain/consultor-de-ocupacion';

/**
 * Adaptador del puerto `ConsultorDeOcupacion` para el reporte de ocupación.
 * Lee la tabla de camas (de Recursos) en modo solo lectura: es un trade-off consciente para un
 * reporte; si Recursos expusiera una consulta en su `public/`, este adaptador debería usarla.
 */
@Injectable()
export class ConsultorDeOcupacionPrisma implements ConsultorDeOcupacion {
  constructor(private readonly prisma: PrismaService) {}

  async consultarOcupacion(): Promise<ResumenOcupacion> {
    const camas = await this.prisma.cama.findMany({ select: { estado: true } });
    return this.procesarConteo(camas);
  }

  private procesarConteo(camas: { estado: string }[]): ResumenOcupacion {
    const conteo = { ocupadas: 0, libres: 0, enLimpieza: 0, bloqueadas: 0 };
    for (const c of camas) {
      if (c.estado === 'OCUPADA') conteo.ocupadas++;
      else if (c.estado === 'LIBRE') conteo.libres++;
      else if (c.estado === 'EN_LIMPIEZA') conteo.enLimpieza++;
      else if (c.estado === 'BLOQUEADA') conteo.bloqueadas++;
    }

    const totalCamas = camas.length;
    const porcentajeOcupacion =
      totalCamas > 0 ? Number(((conteo.ocupadas / totalCamas) * 100).toFixed(2)) : 0;

    return { totalCamas, ...conteo, porcentajeOcupacion };
  }
}
