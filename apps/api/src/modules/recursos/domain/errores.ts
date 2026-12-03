import {
  Conflicto,
  ErrorDeValidacion,
  NoEncontrado,
  Prohibido,
} from '../../../building-blocks/domain';

export class TransicionDeCamaInvalida extends Conflicto {
  constructor(desde: string, hacia: string) {
    super(
      `No se permite la transición de estado de cama desde '${desde}' hacia '${hacia}'`,
      'TRANSICION_CAMA_INVALIDA',
    );
  }
}

export class CamaNoLibre extends Conflicto {
  constructor(camaId: string, estadoActual: string) {
    super(
      `La cama '${camaId}' no está libre para internar (estado actual: '${estadoActual}')`,
      'CAMA_NO_LIBRE',
    );
  }
}

export class PacienteYaInternado extends Conflicto {
  constructor(pacienteId: string) {
    super(`El paciente '${pacienteId}' ya posee una internación activa`, 'PACIENTE_YA_INTERNADO');
  }
}

/** Un médico intentó internar un paciente a nombre de otro médico. */
export class InternacionAOtroMedico extends Prohibido {
  constructor() {
    super('Como médico solo podés internar pacientes a tu nombre', 'INTERNACION_A_OTRO_MEDICO');
  }
}

/** El usuario logueado (rol MEDICO) no tiene un perfil médico vinculado en Admisión. */
export class MedicoNoVinculado extends Prohibido {
  constructor() {
    super('Tu usuario no tiene un perfil médico asociado', 'MEDICO_NO_VINCULADO');
  }
}

/** Un médico intentó dar de alta una internación que no está a su nombre. */
export class AltaDeInternacionAjena extends Prohibido {
  constructor() {
    super(
      'Como médico solo podés dar de alta tus propias internaciones',
      'ALTA_DE_INTERNACION_AJENA',
    );
  }
}

export class InternacionYaFinalizada extends Conflicto {
  constructor(internacionId: string) {
    super(
      `La internación '${internacionId}' ya ha sido finalizada previamente`,
      'INTERNACION_YA_FINALIZADA',
    );
  }
}

export class StockInsuficiente extends Conflicto {
  constructor(insumoId: string, stockActual: number, cantidadRequerida: number) {
    super(
      `Stock insuficiente para el insumo '${insumoId}'. Actual: ${stockActual}, solicitado: ${cantidadRequerida}`,
      'STOCK_INSUFICIENTE',
    );
  }
}

export class CantidadInvalida extends ErrorDeValidacion {
  constructor(mensaje = 'La cantidad debe ser un entero positivo mayor a cero') {
    super(mensaje, 'CANTIDAD_INVALIDA');
  }
}

export class CamaNoEncontrada extends NoEncontrado {
  constructor(id: string) {
    super(`Cama con id '${id}' no encontrada`, 'CAMA_NO_ENCONTRADA');
  }
}

export class InternacionNoEncontrada extends NoEncontrado {
  constructor(id: string) {
    super(`Internación con id '${id}' no encontrada`, 'INTERNACION_NO_ENCONTRADA');
  }
}

export class InsumoNoEncontrado extends NoEncontrado {
  constructor(criterio: string) {
    super(`Insumo '${criterio}' no encontrado`, 'INSUMO_NO_ENCONTRADO');
  }
}

export class DatosDeInsumoInvalidos extends ErrorDeValidacion {
  constructor(mensaje: string) {
    super(mensaje, 'DATOS_INSUMO_INVALIDOS');
  }
}

export class InsumoYaExiste extends Conflicto {
  constructor(codigo: string) {
    super(`Ya existe un insumo con el código ${codigo}`, 'INSUMO_DUPLICADO');
  }
}

/**
 * El descuento automático de stock (al administrar medicación) busca el insumo por su
 * medicamento asociado: si dos insumos lo comparten, no sabría cuál descontar.
 */
export class MedicamentoYaAsociado extends Conflicto {
  constructor(medicamento: string, insumoExistente: string) {
    super(
      `El medicamento "${medicamento}" ya está asociado al insumo ${insumoExistente}`,
      'MEDICAMENTO_YA_ASOCIADO',
    );
  }
}
