import type { Solicitante } from '../../../../building-blocks/application';

export interface ReservarTurnoDatos {
  pacienteId: string;
  medicoId: string;
  inicio: string; // ISO DateTime
  fin?: string; // Optional, ISO DateTime (if omitted, calculated from agenda duration)
  motivoConsulta?: string | null;
  creadoPor: string;
  solicitante?: Solicitante;
}

export class ReservarTurnoCommand {
  readonly pacienteId: string;
  readonly medicoId: string;
  readonly inicio: Date;
  readonly fin?: Date;
  readonly motivoConsulta: string | null;
  readonly creadoPor: string;
  readonly solicitante?: Solicitante;

  constructor(datos: ReservarTurnoDatos) {
    this.pacienteId = datos.pacienteId;
    this.medicoId = datos.medicoId;
    this.inicio = new Date(datos.inicio);
    this.fin = datos.fin ? new Date(datos.fin) : undefined;
    this.motivoConsulta = datos.motivoConsulta ?? null;
    this.creadoPor = datos.creadoPor;
    this.solicitante = datos.solicitante;
  }
}
