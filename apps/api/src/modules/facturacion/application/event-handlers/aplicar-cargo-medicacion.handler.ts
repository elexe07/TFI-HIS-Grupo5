import { Inject, Injectable, Logger } from '@nestjs/common';
import { OnEvent } from '@nestjs/event-emitter';
import { createHash } from 'node:crypto';
import { CLOCK, type Clock } from '../../../../building-blocks/application';
import { MEDICACION_ADMINISTRADA, type MedicacionAdministrada } from '../../../enfermeria/public';
import { Cargo } from '../../domain/cargo';
import { Cuenta } from '../../domain/cuenta';
import { ConceptoCargo, EstadoCuenta, TipoCuenta } from '../../domain/enums';
import { CUENTA_REPOSITORY, type CuentaRepository } from '../../domain/cuenta.repository';
import {
  OBRA_SOCIAL_REPOSITORY,
  type ObraSocialRepository,
} from '../../domain/obra-social.repository';
import { TARIFA_REPOSITORY, type TarifaRepository } from '../../domain/tarifa.repository';

@Injectable()
export class AplicarCargoMedicacionHandler {
  private readonly logger = new Logger(AplicarCargoMedicacionHandler.name);

  constructor(
    @Inject(CUENTA_REPOSITORY)
    private readonly cuentaRepo: CuentaRepository,
    @Inject(TARIFA_REPOSITORY)
    private readonly tarifaRepo: TarifaRepository,
    @Inject(OBRA_SOCIAL_REPOSITORY)
    private readonly obraSocialRepo: ObraSocialRepository,
    @Inject(CLOCK)
    private readonly clock: Clock,
  ) {}

  @OnEvent(MEDICACION_ADMINISTRADA)
  async manejar(evento: MedicacionAdministrada): Promise<void> {
    const yaProcesado = await this.cuentaRepo.existeCargoConOrigenEvento(evento.eventoId);
    if (yaProcesado) {
      this.logger.debug(`Evento ${evento.eventoId} ya fue procesado anteriormente`);
      return;
    }

    const { pacienteId, internacionId, medicamento, administracionId } = evento;
    const ahora = this.clock.ahora();

    const cuenta = await this.resolverCuenta({
      pacienteId,
      internacionId,
      referenciaAmbulatoriaId: administracionId || evento.eventoId,
      ahora,
    });

    const tarifaBase = await this.tarifaRepo.buscarPorConcepto(ConceptoCargo.MEDICACION);
    const montoBase = tarifaBase ? tarifaBase.monto : 2500;

    // 1. Determinar precio específico del medicamento / insumo
    const precioMedicamento = this.obtenerPrecioPorInsumo(medicamento, montoBase);

    const cargoMed = Cargo.crear({
      cuentaId: cuenta.id,
      concepto: ConceptoCargo.MEDICACION,
      descripcion: `Medicación: ${medicamento}`,
      cantidad: 1,
      montoUnitario: precioMedicamento,
      origenEventoId: evento.eventoId,
      createdAt: ahora,
    });
    cuenta.agregarCargo(cargoMed, ahora);

    this.agregarCargosInsumosDescartables(cuenta, evento, ahora);

    await this.cuentaRepo.guardar(cuenta);

    this.logger.log(
      `Cargos de medicación e insumos (${medicamento}) aplicados a cuenta [${cuenta.tipo}] ${cuenta.id}`,
    );
  }

  private agregarCargosInsumosDescartables(
    cuenta: Cuenta,
    evento: MedicacionAdministrada,
    ahora: Date,
  ): void {
    const { medicamento, eventoId } = evento;
    const medLower = medicamento.toLowerCase();
    const esInyectable =
      medLower.includes('inyectable') ||
      medLower.includes('iny.') ||
      medLower.includes('inyeccion') ||
      medLower.includes('dexametasona');

    if (esInyectable) {
      cuenta.agregarCargo(
        Cargo.crear({
          cuentaId: cuenta.id,
          concepto: ConceptoCargo.MEDICACION,
          descripcion: 'Insumo descartable: Jeringa 5 ml',
          cantidad: 1,
          montoUnitario: 800,
          origenEventoId: this.idDeterministico(eventoId, 'jeringa'),
          createdAt: ahora,
        }),
        ahora,
      );
      cuenta.agregarCargo(
        Cargo.crear({
          cuentaId: cuenta.id,
          concepto: ConceptoCargo.MEDICACION,
          descripcion: 'Insumo descartable: Gasa estéril (antisepsia)',
          cantidad: 1,
          montoUnitario: 500,
          origenEventoId: this.idDeterministico(eventoId, 'gasa'),
          createdAt: ahora,
        }),
        ahora,
      );
    }

    if (
      medLower.includes('curacion') ||
      medLower.includes('curación') ||
      medLower.includes('gasa')
    ) {
      cuenta.agregarCargo(
        Cargo.crear({
          cuentaId: cuenta.id,
          concepto: ConceptoCargo.MEDICACION,
          descripcion: 'Insumo descartable: Gasas estériles para curación (x2)',
          cantidad: 2,
          montoUnitario: 500,
          origenEventoId: this.idDeterministico(eventoId, 'curacion'),
          createdAt: ahora,
        }),
        ahora,
      );
    }
  }

  private idDeterministico(eventoId: string, sufijo: string): string {
    const hex = createHash('sha256').update(`${eventoId}:${sufijo}`).digest('hex');
    const variant = ((parseInt(hex.slice(16, 18), 16) & 0x3f) | 0x80).toString(16).padStart(2, '0');
    return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-4${hex.slice(13, 16)}-${variant}${hex.slice(18, 20)}-${hex.slice(20, 32)}`;
  }

  private obtenerPrecioPorInsumo(nombre: string, precioBase: number): number {
    const n = nombre.toLowerCase();
    if (n.includes('dexametasona')) return 5800;
    if (n.includes('amoxicilina')) return 3500;
    if (n.includes('ibuprofeno')) return 2200;
    if (n.includes('paracetamol')) return 1800;
    if (n.includes('curacion') || n.includes('curación')) return 4200;
    return precioBase;
  }

  private async resolverCuenta(params: {
    pacienteId: string;
    internacionId: string | undefined;
    referenciaAmbulatoriaId: string;
    ahora: Date;
  }): Promise<Cuenta> {
    const { pacienteId, internacionId, referenciaAmbulatoriaId, ahora } = params;
    // Verificar si realmente existe una internación para este paciente en la base de datos
    let existeInternacion = false;
    if (internacionId) {
      existeInternacion = this.cuentaRepo.existeInternacion
        ? await this.cuentaRepo.existeInternacion(internacionId)
        : true;
    }

    // Si el paciente ESTÁ internado efectivamente:
    if (internacionId && existeInternacion) {
      const cuentaInt = await this.cuentaRepo.buscarPorTipoYReferencia(
        TipoCuenta.INTERNACION,
        internacionId,
      );
      if (cuentaInt) {
        return cuentaInt;
      }

      const cobertura = await this.obtenerCoberturaPaciente(pacienteId);
      return Cuenta.abrir({
        pacienteId,
        tipo: TipoCuenta.INTERNACION,
        referenciaId: internacionId,
        coberturaValidada: cobertura.coberturaValidada,
        porcentajeCobertura: cobertura.porcentajeCobertura,
        ahora,
      });
    }

    // Si NO está internado: es atención ambulatoria/consulta/guardia -> TipoCuenta.CONSULTA
    const cuentasPaciente = await this.cuentaRepo.listarPorPaciente(pacienteId);
    const cuentaConsultaAbierta = cuentasPaciente.find(
      (c) => c.tipo === TipoCuenta.CONSULTA && c.estado === EstadoCuenta.ABIERTA,
    );
    if (cuentaConsultaAbierta) {
      return cuentaConsultaAbierta;
    }

    const cobertura = await this.obtenerCoberturaPaciente(pacienteId);
    return Cuenta.abrir({
      pacienteId,
      tipo: TipoCuenta.CONSULTA,
      referenciaId: referenciaAmbulatoriaId,
      coberturaValidada: cobertura.coberturaValidada,
      porcentajeCobertura: cobertura.porcentajeCobertura,
      ahora,
    });
  }

  private async obtenerCoberturaPaciente(
    pacienteId: string,
  ): Promise<{ coberturaValidada: boolean; porcentajeCobertura: number | null }> {
    try {
      const infoOS = this.obraSocialRepo.buscarPorPacienteId
        ? await this.obraSocialRepo.buscarPorPacienteId(pacienteId)
        : null;

      if (infoOS && infoOS.porcentajeCobertura > 0) {
        return {
          porcentajeCobertura: infoOS.porcentajeCobertura,
          coberturaValidada: true,
        };
      }
    } catch {
      // Cobertura por defecto
    }

    return { coberturaValidada: false, porcentajeCobertura: null };
  }
}
