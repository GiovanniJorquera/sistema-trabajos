import { CommonModule } from '@angular/common';
import { Component, input, output } from '@angular/core';
import { RouterLink, RouterLinkActive } from '@angular/router';
import { CuadrillaCarga } from '../core/services/trabajo';

export interface FiltroOficina { clave: string; etiqueta: string; color: string; total: number }

@Component({
  selector: 'app-oficina-sidebar',
  imports: [CommonModule, RouterLink, RouterLinkActive],
  templateUrl: './oficina-sidebar.html',
  styleUrl: './oficina-sidebar.scss'
})
export class OficinaSidebar {
  readonly rol = input<string>();
  readonly total = input<number | null>(null);
  readonly filtros = input<FiltroOficina[]>([]);
  readonly vista = input('');
  readonly cuadrillas = input<CuadrillaCarga[] | null>(null);
  readonly cambiar = output<string>();
  readonly salir = output<void>();
}
