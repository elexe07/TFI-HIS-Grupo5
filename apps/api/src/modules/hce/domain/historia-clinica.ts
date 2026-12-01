import { AggregateRoot, generarId } from '../../../building-blocks/domain';
import { Alergia, type SeveridadAlergia } from './alergia';
import { AntecedenteFamiliar } from './antecedente-familiar';
import { Estudio, type TipoEstudio } from './estudio';
import { Evolucion } from './evolucion';
import { Prescripcion } from './prescripcion';
import { AlergiaDuplicada, PacienteAlergicoAMedicamento, ParametroInvalidoHCE } from './errores';
import { EvolucionRegistrada } from './events/evolucion-registrada';
import { PrescripcionCreada } from './events/prescripcion-creada';

export class HistoriaClinica extends AggregateRoot {
  private readonly _alergias: Alergia[];
  private readonly _antecedentes: AntecedenteFamiliar[];
  private readonly _evoluciones: Evolucion[];
  private readonly _prescripciones: Prescripcion[];
  private readonly _estudios: Estudio[];

  private constructor(
    id: string,
    readonly pacienteId: string,
    readonly creadoEn: Date,
    readonly origenEventoId?: string,
    alergias: Alergia[] = [],
    antecedentes: AntecedenteFamiliar[] = [],
    evoluciones: Evolucion[] = [],
    prescripciones: Prescripcion[] = [],
    estudios: Estudio[] = [],
  ) {
    super(id);
    this._alergias = [...alergias];
    this._antecedentes = [...antecedentes];
    this._evoluciones = [...evoluciones];
    this._prescripciones = [...prescripciones];
    this._estudios = [...estudios];
  }

  static abrir(pacienteId: string, ahora: Date, origenEventoId?: string): HistoriaClinica {
    return new HistoriaClinica(generarId(), pacienteId, ahora, origenEventoId);
  }

  static reconstituir(
    id: string,
    pacienteId: string,
    creadoEn: Date,
    origenEventoId?: string,
    alergias: Alergia[] = [],
    antecedentes: AntecedenteFamiliar[] = [],
    evoluciones: Evolucion[] = [],
    prescripciones: Prescripcion[] = [],
    estudios: Estudio[] = [],
  ): HistoriaClinica {
    return new HistoriaClinica(
      id,
      pacienteId,
      creadoEn,
      origenEventoId,
      alergias,
      antecedentes,
      evoluciones,
      prescripciones,
      estudios,
    );
  }

  get alergias(): readonly Alergia[] {
    return this._alergias;
  }

  get antecedentes(): readonly AntecedenteFamiliar[] {
    return this._antecedentes;
  }

  get evoluciones(): readonly Evolucion[] {
    return this._evoluciones;
  }

  get prescripciones(): readonly Prescripcion[] {
    return this._prescripciones;
  }

  get estudios(): readonly Estudio[] {
    return this._estudios;
  }

  registrarAlergia(
    sustancia: string,
    severidad: SeveridadAlergia,
    ahora: Date,
    registradoPor: string,
  ): Alergia {
    const sustanciaLimpia = sustancia.trim();
    if (!sustanciaLimpia) {
      throw new ParametroInvalidoHCE('La sustancia alérgena no puede estar vacía');
    }

    const yaExiste = this._alergias.some(
      (a) => a.sustancia.trim().toLowerCase() === sustanciaLimpia.toLowerCase(),
    );
    if (yaExiste) {
      throw new AlergiaDuplicada(sustanciaLimpia);
    }

    const alergia = Alergia.crear(sustanciaLimpia, severidad, ahora, registradoPor);
    this._alergias.push(alergia);
    return alergia;
  }

  registrarAntecedente(
    parentesco: string,
    condicion: string,
    ahora: Date,
    registradoPor: string,
  ): AntecedenteFamiliar {
    if (!parentesco.trim() || !condicion.trim()) {
      throw new ParametroInvalidoHCE('El parentesco y la condición médica son obligatorios');
    }
    const antecedente = AntecedenteFamiliar.crear(parentesco, condicion, ahora, registradoPor);
    this._antecedentes.push(antecedente);
    return antecedente;
  }

  registrarEvolucion(
    medicoId: string,
    motivo: string,
    diagnostico: string,
    ahora: Date,
    tratamiento?: string,
    turnoId?: string,
    internacionId?: string,
  ): Evolucion {
    if (!motivo.trim() || !diagnostico.trim()) {
      throw new ParametroInvalidoHCE('El motivo y el diagnóstico son obligatorios');
    }
    const evolucion = Evolucion.crear(
      medicoId,
      motivo,
      diagnostico,
      ahora,
      tratamiento,
      turnoId,
      internacionId,
    );
    this._evoluciones.push(evolucion);

    this.registrarEvento(
      new EvolucionRegistrada(
        evolucion.id,
        this.pacienteId,
        medicoId,
        ahora,
        turnoId,
        internacionId,
      ),
    );

    return evolucion;
  }

  crearPrescripcion(
    medicoId: string,
    medicamento: string,
    dosis: string,
    frecuenciaHoras: number,
    duracionDias: number,
    ahora: Date,
    evolucionId?: string,
    internacionId?: string,
  ): Prescripcion {
    const medicamentoLimpio = medicamento.trim();
    if (!medicamentoLimpio || !dosis.trim()) {
      throw new ParametroInvalidoHCE('El medicamento y la dosis son obligatorios');
    }
    if (!Number.isInteger(frecuenciaHoras) || frecuenciaHoras <= 0) {
      throw new ParametroInvalidoHCE('La frecuencia en horas debe ser un entero positivo');
    }
    if (!Number.isInteger(duracionDias) || duracionDias <= 0) {
      throw new ParametroInvalidoHCE('La duración en días debe ser un entero positivo');
    }

    // Validar si el paciente es alérgico (normalizando espacios y mayúsculas)
    const medLower = medicamentoLimpio.toLowerCase();
    const tieneAlergia = this._alergias.some((a) => {
      const sustLower = a.sustancia.trim().toLowerCase();
      return sustLower.length > 0 && (medLower.includes(sustLower) || sustLower.includes(medLower));
    });
    if (tieneAlergia) {
      throw new PacienteAlergicoAMedicamento(medicamentoLimpio);
    }

    const prescripcion = Prescripcion.crear(
      medicoId,
      medicamentoLimpio,
      dosis,
      frecuenciaHoras,
      duracionDias,
      ahora,
      evolucionId,
    );
    this._prescripciones.push(prescripcion);

    this.registrarEvento(
      new PrescripcionCreada(
        prescripcion.id,
        this.pacienteId,
        medicamentoLimpio,
        dosis,
        frecuenciaHoras,
        duracionDias,
        ahora,
        internacionId,
      ),
    );

    return prescripcion;
  }

  registrarEstudio(
    tipo: TipoEstudio,
    descripcion: string,
    fecha: Date,
    registradoPor: string,
    ahora: Date,
    resultado?: string,
  ): Estudio {
    if (!descripcion.trim()) {
      throw new ParametroInvalidoHCE('La descripción del estudio es obligatoria');
    }
    if (!(fecha instanceof Date) || Number.isNaN(fecha.getTime())) {
      throw new ParametroInvalidoHCE('La fecha del estudio es inválida');
    }
    const estudio = Estudio.crear(tipo, descripcion, fecha, registradoPor, ahora, resultado);
    this._estudios.push(estudio);
    return estudio;
  }
}
