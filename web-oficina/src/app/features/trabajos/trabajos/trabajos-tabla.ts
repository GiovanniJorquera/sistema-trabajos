import { CommonModule } from '@angular/common';
import { Component, input, output } from '@angular/core';
import { FormsModule } from '@angular/forms';

export interface TrabajoOficina {
  id: number;
  aviso?: string | null;
  cuenta_contrato?: string | null;
  direccion?: string | null;
  localidad?: string | null;
  fecha?: string | null;
  hora?: string | null;
  tipo?: string | null;
  resultado?: string | null;
  trabajador_id?: number | null;
  trabajador_nombre?: string | null;
  cuadrilla_id?: number | null;
  cuadrilla_nombre?: string | null;
  estado_plataforma?: string | null;
  medidor?: string | null;
  accion?: string | null;
}

export function permiteDespacho(trabajo: TrabajoOficina): boolean {
  return trabajo.trabajador_id == null && ['PENDIENTE', 'POR_REVISAR'].includes(trabajo.resultado || '');
}

@Component({
  selector: 'app-trabajos-tabla',
  imports: [CommonModule, FormsModule],
  templateUrl: './trabajos-tabla.html',
  styleUrl: './trabajos-tabla.scss'
})
export class TrabajosTabla {
  readonly trabajos = input.required<TrabajoOficina[]>();
  readonly cargando = input(false);
  readonly seleccion = input.required<Set<number>>();
  readonly inspeccion = input<TrabajoOficina | null>();
  readonly puedeDespachar = input(false);
  readonly total = input.required<number>();
  readonly inicio = input.required<number>();
  readonly fin = input.required<number>();
  readonly limite = input.required<number>();
  readonly opciones = input.required<readonly number[]>();
  readonly inspeccionar = output<TrabajoOficina>();
  readonly seleccionar = output<{ id: number; marcado: boolean }>();
  readonly seleccionarPagina = output<boolean>();
  readonly cambiarLimite = output<number>();
  readonly anterior = output<void>();
  readonly siguiente = output<void>();
  readonly permiteDespacho = permiteDespacho;

  get elegibles(): TrabajoOficina[] { return this.trabajos().filter(permiteDespacho); }
  get todosMarcados(): boolean {
    const ids = this.seleccion();
    return this.elegibles.length > 0 && this.elegibles.every(t => ids.has(t.id));
  }
}
