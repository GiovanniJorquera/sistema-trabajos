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
      cuadrilla_id: this.filtros.cuadrilla_id || undefined
    }).subscribe({
      next: respuesta => {
        this.cargando = false;
        this.trabajos = respuesta.success ? respuesta.data || [] : [];
      },
      error: error => {
        this.cargando = false;
        this.trabajos = [];
        this.mensajeError = 'Error al obtener el listado de trabajos.';
        console.error(error);
      }
    });
  }

  cambiarVista(vista: string): void {
    if (this.vistaActual !== vista) {
      this.vistaActual = vista;
      this.cargarTrabajos();
    }
  }

  limpiarFiltros(): void {
    this.filtros = { fecha_desde: '', fecha_hasta: '', cuadrilla_id: '' };
    this.cargarTrabajos();
  }

  cerrarSesion(): void {
    this.authService.logout();
    this.router.navigate(['/login']);
  }
}
