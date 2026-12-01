import { Inject, Injectable } from '@nestjs/common';
import { CLOCK, type Clock } from '../../../building-blocks/application';
import type { LimitadorDeIntentos } from '../application/ports/limitador-de-intentos';

export const MAX_INTENTOS = 10;
export const VENTANA_MINUTOS = 15;
/** Tope de claves guardadas, para que la memoria no crezca sin límite. */
const MAX_CLAVES = 10_000;

interface Ventana {
  intentos: number;
  venceEn: number;
}

/** Cuenta los intentos en la memoria del proceso: con varias instancias hace falta uno compartido. */
@Injectable()
export class LimitadorDeIntentosEnMemoria implements LimitadorDeIntentos {
  private readonly ventanas = new Map<string, Ventana>();

  constructor(@Inject(CLOCK) private readonly reloj: Clock) {}

  registrar(clave: string): boolean {
    const ahora = this.reloj.ahora().getTime();
    const actual = this.ventanas.get(clave);
    if (actual && actual.venceEn > ahora) {
      actual.intentos += 1;
      return actual.intentos <= MAX_INTENTOS;
    }

    this.ventanas.delete(clave);
    this.hacerLugar();
    this.ventanas.set(clave, { intentos: 1, venceEn: ahora + VENTANA_MINUTOS * 60_000 });
    return true;
  }

  limpiar(clave: string): void {
    this.ventanas.delete(clave);
  }

  /** El Map conserva el orden de inserción: la primera clave es la ventana más vieja. */
  private hacerLugar(): void {
    if (this.ventanas.size < MAX_CLAVES) return;
    const [masVieja] = this.ventanas.keys();
    if (masVieja !== undefined) this.ventanas.delete(masVieja);
  }
}
