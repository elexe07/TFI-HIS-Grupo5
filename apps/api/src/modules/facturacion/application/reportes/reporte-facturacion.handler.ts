import { Inject, Injectable } from '@nestjs/common';
import type { CasoDeUso } from '../../../../building-blocks/application/caso-de-uso';
import { ErrorDeValidacion } from '../../../../building-blocks/domain';
import {
  REPORTE_FACTURACION_REPOSITORY,
  type ReporteFacturacionPeriodo,
  type ReporteFacturacionRepository,
} from '../../domain/reporte-facturacion.repository';

export interface ReporteFacturacionQuery {
  readonly desde: Date;
  readonly hasta: Date;
}

@Injectable()
export class ReporteFacturacionHandler implements CasoDeUso<
  ReporteFacturacionQuery,
  ReporteFacturacionPeriodo
> {
  constructor(
    @Inject(REPORTE_FACTURACION_REPOSITORY)
    private readonly reporteRepo: ReporteFacturacionRepository,
  ) {}

  async ejecutar(query: ReporteFacturacionQuery): Promise<ReporteFacturacionPeriodo> {
    if (Number.isNaN(query.desde.getTime()) || Number.isNaN(query.hasta.getTime())) {
      throw new ErrorDeValidacion('Las fechas del reporte son inválidas');
    }
    if (query.hasta < query.desde) {
      throw new ErrorDeValidacion('La fecha hasta no puede ser menor a la fecha desde');
    }
    const maxRangoMs = 366 * 24 * 60 * 60 * 1000;
    if (query.hasta.getTime() - query.desde.getTime() > maxRangoMs) {
      throw new ErrorDeValidacion('El rango máximo permitido para el reporte es de 366 días');
    }
    return this.reporteRepo.generarReporte(query.desde, query.hasta);
  }
}
