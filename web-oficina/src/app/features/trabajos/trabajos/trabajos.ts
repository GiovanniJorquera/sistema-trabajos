import { Component, OnInit } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { TrabajoService } from '../../../core/services/trabajo';
import { AuthService } from '../../../core/services/auth';

@Component({
  selector: 'app-trabajos',
  standalone: true,
  imports: [CommonModule, FormsModule, RouterLink],
  templateUrl: './trabajos.html',
  styleUrls: ['./trabajos.scss']
})
export class TrabajosComponent implements OnInit {
  vistas = [
    { clave: 'PENDIENTES', etiqueta: 'Pendientes', color: 'amber' },
    { clave: 'CORTE', etiqueta: 'Cortes', color: 'rose' },
    { clave: 'REPOSICION', etiqueta: 'Reposiciones', color: 'emerald' },
    { clave: 'FALLIDAS', etiqueta: 'Fallidas', color: 'slate' }
  ];

  vistaActual = 'PENDIENTES';
  trabajos: any[] = [];
  totalTrabajos = 0;
  conteos: Record<string, number> | null = null;
  limite = 50; // Optimizado: 50 filas por página para respuesta inmediata
  offset = 0;
  cargando = false;
  mensajeError = '';
  usuarioActual: any = null;

  // Selección para panel inspector de detalle
  trabajoSeleccionado: any = null;
  textoBusqueda = '';

  filtros = {
    fecha_desde: '',
    fecha_hasta: '',
    cuadrilla_id: ''
  };

  constructor(
    private trabajoService: TrabajoService,
    private authService: AuthService,
    private router: Router
  ) {}

  ngOnInit(): void {
    this.authService.usuarioActual$.subscribe(user => {
      this.usuarioActual = user;
    });
    this.cargarTrabajos();
  }

  cargarTrabajos(): void {
    this.cargando = true;
    this.mensajeError = '';

    this.trabajoService.obtenerTrabajos({
      vista: this.vistaActual,
      busqueda: this.textoBusqueda || undefined,
      fecha_desde: this.filtros.fecha_desde || undefined,
      fecha_hasta: this.filtros.fecha_hasta || undefined,
      cuadrilla_id: this.filtros.cuadrilla_id || undefined,
      limit: this.limite,
      offset: this.offset
    }).subscribe({
      next: respuesta => {
        this.cargando = false;
        this.trabajos = respuesta.success ? respuesta.data || [] : [];
        this.totalTrabajos = respuesta.success ? respuesta.total : 0;
        this.conteos = respuesta.success ? respuesta.conteos : null;

        // Mantener selección si existe en los nuevos datos
        if (this.trabajoSeleccionado) {
          const match = this.trabajos.find(t => t.id === this.trabajoSeleccionado.id);
          this.trabajoSeleccionado = match || null;
        }
      },
      error: error => {
        this.cargando = false;
        this.trabajos = [];
        this.totalTrabajos = 0;
        this.conteos = null;
        this.trabajoSeleccionado = null;
        this.mensajeError = 'Error al obtener el listado de trabajos.';
        console.error(error);
      }
    });
  }

  cambiarVista(vista: string): void {
    if (this.vistaActual !== vista) {
      this.vistaActual = vista;
      this.offset = 0;
      this.cargarTrabajos();
    }
  }

  cambiarFiltros(): void {
    this.offset = 0;
    this.cargarTrabajos();
  }

  limpiarFiltros(): void {
    this.filtros = { fecha_desde: '', fecha_hasta: '', cuadrilla_id: '' };
    this.textoBusqueda = '';
    this.offset = 0;
    this.cargarTrabajos();
  }

  limpiarBusqueda(): void {
    this.textoBusqueda = '';
    this.offset = 0;
    this.cargarTrabajos();
  }

  cambiarLimite(limite: number): void {
    this.limite = limite;
    this.offset = 0;
    this.cargarTrabajos();
  }

  paginaAnterior(): void {
    this.offset = Math.max(0, this.offset - this.limite);
    this.cargarTrabajos();
  }

  paginaSiguiente(): void {
    if (this.offset + this.trabajos.length < this.totalTrabajos) {
      this.offset += this.limite;
      this.cargarTrabajos();
    }
  }

  seleccionarTrabajo(t: any): void {
    if (this.trabajoSeleccionado?.id === t.id) {
      this.trabajoSeleccionado = null;
    } else {
      this.trabajoSeleccionado = t;
    }
  }

  cerrarDetalle(): void {
    this.trabajoSeleccionado = null;
  }

  get totalPages(): number {
    return Math.ceil(this.totalTrabajos / this.limite) || 1;
  }

  get currentPage(): number {
    return Math.floor(this.offset / this.limite) + 1;
  }

  get trabajosFiltrados(): any[] {
    return this.trabajos;
  }

  cerrarSesion(): void {
    this.authService.logout();
    this.router.navigate(['/login']);
  }
}
