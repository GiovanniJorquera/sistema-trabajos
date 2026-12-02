import { CommonModule } from '@angular/common';
import { Component, HostListener, computed, input, output, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { CuadrillaCarga } from '../core/services/trabajo';
import { FiltroOficina, OficinaSidebar } from './oficina-sidebar';

@Component({
  selector: 'app-oficina-layout',
  imports: [CommonModule, FormsModule, OficinaSidebar],
  templateUrl: './oficina-layout.html',
  styleUrl: './oficina-layout.scss'
})
export class OficinaLayout {
  readonly usuario = input<string>();
  readonly rol = input<string>();
  readonly mostrarBusqueda = input(false);
  readonly mostrarConexion = input(false);
  readonly busqueda = input('');
  readonly apiDisponible = input<boolean | null>(null);
  readonly filtros = input<FiltroOficina[]>([]);
  readonly vista = input('');
  readonly total = input<number | null>(null);
  readonly cuadrillas = input<CuadrillaCarga[] | null>(null);
  readonly salir = output<void>();
  readonly busquedaChange = output<string>();
  readonly buscar = output<void>();
  readonly cambiarVista = output<string>();

  private readonly red = signal(navigator.onLine);
  readonly estado = computed(() => {
    if (!this.red()) return 'Sin conexión';
    if (this.apiDisponible() === null) return 'Verificando';
    return this.apiDisponible() ? 'Conectado' : 'API inaccesible';
  });

  @HostListener('window:online')
  @HostListener('window:offline')
  actualizarRed(): void {
    this.red.set(navigator.onLine);
  }
}
