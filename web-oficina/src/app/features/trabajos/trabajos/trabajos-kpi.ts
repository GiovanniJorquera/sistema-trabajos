import { CommonModule } from '@angular/common';
import { Component, input, output } from '@angular/core';

@Component({
  selector: 'app-trabajos-kpi',
  imports: [CommonModule],
  templateUrl: './trabajos-kpi.html',
  styleUrl: './trabajos-kpi.scss'
})
export class TrabajosKpi {
  readonly vista = input.required<string>();
  readonly conteos = input<Record<string, number> | null>(null);
  readonly total = input.required<number | null>();
  readonly cambiar = output<string>();

  porcentaje(clave: string): string {
    const total = this.total();
    return total ? ((this.conteos()?.[clave] ?? 0) / total).toLocaleString('es-CL', {
      style: 'percent', maximumFractionDigits: 1
    }) : '0%';
  }
}
