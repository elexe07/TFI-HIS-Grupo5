import type { Solicitante } from '../../../../building-blocks/application';

export class ListarInternacionesQuery {
  constructor(
    readonly estado?: string,
    readonly solicitante?: Solicitante,
  ) {}
}
