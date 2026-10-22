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
    { clave: 'PENDIENTES', etiqueta: 'Pendientes', color: 'warning' },
    { clave: 'CORTE', etiqueta: 'Cortes', color: 'danger' },
    { clave: 'REPOSICION', etiqueta: 'Reposiciones', color: 'success' },
    { clave: 'FALLIDAS', etiqueta: 'Fallidas', color: 'secondary' }
  ];

  vistaActual = 'PENDIENTES';
  trabajos: any[] = [];
  totalTrabajos = 0;
  conteos: Record<string, number> | null = null;
  limite = 250;
  offset = 0;
  readonly opcionesLimite = [250, 500, 1000];
  cargando = false;
  mensajeError = '';
  usuarioActual: any = null;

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
      },
      error: error => {
        this.cargando = false;
        this.trabajos = [];
        this.totalTrabajos = 0;
        this.conteos = null;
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

  limpiarFiltros(): void {
    this.filtros = { fecha_desde: '', fecha_hasta: '', cuadrilla_id: '' };
    this.offset = 0;
    this.cargarTrabajos();
  }

  get primerResultado(): number {
    return this.totalTrabajos === 0 ? 0 : this.offset + 1;
  }

  get ultimoResultado(): number {
    return this.offset + this.trabajos.length;
  }

  cerrarSesion(): void {
    this.authService.logout();
    this.router.navigate(['/login']);
  }
}
