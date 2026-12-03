import type { Solicitante } from '../../../../building-blocks/application';

export class DarDeAltaCommand {
  readonly internacionId: string;
  readonly egresoEn?: Date;
  readonly solicitante?: Solicitante;

  constructor(props: { internacionId: string; egresoEn?: Date; solicitante?: Solicitante }) {
    this.internacionId = props.internacionId;
    this.egresoEn = props.egresoEn;
    this.solicitante = props.solicitante;
  }
}
