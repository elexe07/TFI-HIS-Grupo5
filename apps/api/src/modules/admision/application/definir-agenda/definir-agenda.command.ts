export interface DefinirFranjaDatos {
  diaSemana: number;
  horaInicio: string;
  horaFin: string;
  duracionTurnoMin: number;
}

export interface SolicitanteAgenda {
  readonly usuarioId: string;
  readonly esMedico: boolean;
}

export class DefinirAgendaCommand {
  readonly medicoId: string;
  readonly franjas: DefinirFranjaDatos[];
  readonly solicitante?: SolicitanteAgenda;

  constructor(datos: {
    medicoId: string;
    franjas: DefinirFranjaDatos[];
    solicitante?: SolicitanteAgenda;
  }) {
    this.medicoId = datos.medicoId;
    this.franjas = datos.franjas;
    this.solicitante = datos.solicitante;
  }
}
