import { Subscription, finalize } from 'rxjs';
import { AbrirModal } from '../../../shared/abrir-modal.directive';
import { OficinaLayout } from '../../../shared/oficina-layout';
import { PanelDespacho } from './panel-despacho';
import { Component, OnDestroy, OnInit, ChangeDetectorRef, inject } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { Router } from '@angular/router';
import { TrabajoService } from '../../../core/services/trabajo';
import {
  AccionResolucionAlerta,
  AlertaDiscrepancia,
  AlertaService
} from '../../../core/services/alerta';
import { AuthService } from '../../../core/services/auth';

@Component({
  selector: 'app-trabajos',
  standalone: true,
  imports: [CommonModule, FormsModule, OficinaLayout, PanelDespacho, AbrirModal],
  templateUrl: './trabajos.html',
  styleUrls: ['./trabajos.scss']
})
export class TrabajosComponent implements OnInit, OnDestroy {
  private readonly cambio = inject(ChangeDetectorRef);
  vistas = [
    { clave: 'ALL', etiqueta: 'Todos', color: 'secondary' },
    { clave: 'PENDIENTES', etiqueta: 'Pendientes', color: 'warning' },
    { clave: 'CORTE', etiqueta: 'Cortes', color: 'danger' },
    { clave: 'REPOSICION', etiqueta: 'Reposiciones', color: 'success' },
    { clave: 'FALLIDAS', etiqueta: 'Fallidas', color: 'secondary' },
    { clave: 'ALERTAS', etiqueta: 'Alertas pendientes', color: 'danger' }
  ];

  vistaActual = 'PENDIENTES';
  trabajos: any[] = [];
  totalTrabajos = 0;
  conteos: Record<string, number> | null = null;
  limite = 250;
  offset = 0;
  readonly opcionesLimite = [250, 500, 1000];
  cargando = false;
  exportando = false;
  mensajeError = '';
  usuarioActual: any = null;

  busqueda = '';
  resultado = '';
  seleccion = new Set<number>();
  inspeccion: any = null;
  despacho: number[] = [];
  mensajeDespacho = '';
  private consulta?: Subscription;
  private consultaFoto?: Subscription;

  get puedeDespachar(): boolean { return this.usuarioActual?.rol === 'ADMIN'; }
  get puedeRevisar(): boolean { return ['ADMIN', 'OFICINA'].includes(this.usuarioActual?.rol); }

  alternarSeleccion(id: number, marcado: boolean): void {
    if (marcado) this.seleccion.add(id);
    else this.seleccion.delete(id);
  }

  iniciarDespacho(): void {
    this.inspeccion = null;
    this.despacho = Array.from(this.seleccion);
  }

  finalizarDespacho(total: number): void {
    this.despacho = [];
    this.inspeccion = null;
    this.mensajeDespacho = total === 1 ? '1 Trabajo actualizado.' : `${total} Trabajos actualizados.`;
    this.cargarTrabajos();
  }

  filtros = {
    fecha_desde: '',
    fecha_hasta: '',
    cuadrilla_id: '',
    tipo: ''
  };

  // Alertas de discrepancia
  alertas: AlertaDiscrepancia[] = [];
  pendientesAlertas = 0;
  cargandoAlertas = false;
  filtroEstadoAlerta = 'PENDIENTE';
  filtroTipoAlerta = '';

  alertaSeleccionada: AlertaDiscrepancia | null = null;
  observacionSupervisor = '';
  resolviendoAlerta = false;
  fotoObjectUrl: string | null = null;
  cargandoFoto = false;
  fotoAmpliada = false;

  constructor(
    private trabajoService: TrabajoService,
    private alertaService: AlertaService,
    private authService: AuthService,
    private router: Router
  ) {}

  ngOnInit(): void {
    this.authService.usuarioActual$.subscribe(user => {
      this.usuarioActual = user;
    });
    this.cargarTrabajos();
    if (this.puedeRevisar) this.cargarAlertas();
  }

  ngOnDestroy(): void {
    this.consulta?.unsubscribe();
    this.liberarFotoUrl();
  }

  cargarTrabajos(): void {
    this.cargando = true;
    this.mensajeError = '';

    this.consulta?.unsubscribe();
    this.seleccion.clear();
    this.consulta = this.trabajoService.obtenerTrabajos({
      vista: this.vistaActual === 'ALL' ? undefined : this.vistaActual === 'ALERTAS' ? 'PENDIENTES' : this.vistaActual,
      ...(this.busqueda.trim() && { busqueda: this.busqueda.trim() }),
      ...(this.vistaActual === 'ALL' && this.resultado && { resultado: this.resultado }),
      fecha_desde: this.filtros.fecha_desde || undefined,
      fecha_hasta: this.filtros.fecha_hasta || undefined,
      cuadrilla_id: this.filtros.cuadrilla_id || undefined,
      tipo: this.filtros.tipo || undefined,
      limit: this.limite,
      offset: this.offset
    }).pipe(finalize(() => this.cambio.markForCheck())).subscribe({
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

  cargarAlertas(): void {
    this.cargandoAlertas = true;
    this.alertaService.obtenerAlertas({
      estado: this.filtroEstadoAlerta || undefined,
      tipo_alerta: this.filtroTipoAlerta || undefined
    }).pipe(finalize(() => this.cambio.markForCheck())).subscribe({
      next: respuesta => {
        this.cargandoAlertas = false;
        this.alertas = respuesta.success ? respuesta.data || [] : [];
        this.pendientesAlertas = respuesta.success ? respuesta.pendientes ?? 0 : 0;
      },
      error: error => {
        this.cargandoAlertas = false;
        this.alertas = [];
        console.error(error);
      }
    });
  }

  cambiarVista(vista: string): void {
    if (this.vistaActual !== vista) {
      this.vistaActual = vista;
      this.offset = 0;
      if (vista === 'ALERTAS') {
        this.cargarAlertas();
      } else {
        this.cargarTrabajos();
      }
    }
  }

  cambiarFiltros(): void {
    this.offset = 0;
    if (this.vistaActual === 'ALERTAS') {
      this.cargarAlertas();
    } else {
      this.cargarTrabajos();
    }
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
    this.busqueda = '';
    this.resultado = '';
    this.filtros = { fecha_desde: '', fecha_hasta: '', cuadrilla_id: '', tipo: '' };
    this.filtroEstadoAlerta = 'PENDIENTE';
    this.filtroTipoAlerta = '';
    this.offset = 0;
    if (this.vistaActual === 'ALERTAS') {
      this.cargarAlertas();
    } else {
      this.cargarTrabajos();
    }
  }

  exportarNovedades(resumen = false): void {
    this.exportando = true;
    this.mensajeError = '';

    const filtros = {
      fecha_desde: this.filtros.fecha_desde || undefined,
      fecha_hasta: this.filtros.fecha_hasta || undefined,
      tipo: this.filtros.tipo || undefined
    };
    const peticion = resumen ? this.trabajoService.exportarResumen(filtros) : this.trabajoService.exportarNovedades(filtros);
    peticion.pipe(finalize(() => this.cambio.markForCheck())).subscribe({
      next: blob => {
        this.exportando = false;
        const url = URL.createObjectURL(blob);
        const enlace = document.createElement('a');
        enlace.href = url;
        enlace.download = resumen ? 'resumen-cierres.xlsx' : 'novedades-trabajos.xlsx';
        document.body.appendChild(enlace);
        enlace.click();
        enlace.remove();
        URL.revokeObjectURL(url);
      },
      error: error => {
        this.exportando = false;
        this.mensajeError = 'Error al exportar el reporte .xlsx.';
        console.error(error);
      }
    });
  }

  abrirPanelAlerta(alerta: AlertaDiscrepancia): void {
    this.alertaSeleccionada = alerta;
    this.observacionSupervisor = '';
    this.fotoAmpliada = false;
    this.liberarFotoUrl();

    if (alerta.foto_url) {
      this.cargandoFoto = true;
      this.consultaFoto = this.alertaService.obtenerFotoEvidencia(alerta.foto_url).pipe(finalize(() => this.cambio.markForCheck())).subscribe({
        next: blob => {
          this.cargandoFoto = false;
          this.fotoObjectUrl = URL.createObjectURL(blob);
        },
        error: () => {
          this.cargandoFoto = false;
          this.fotoObjectUrl = null;
        }
      });
    }
  }

  cerrarPanelAlerta(): void {
    this.alertaSeleccionada = null;
    this.observacionSupervisor = '';
    this.fotoAmpliada = false;
    this.liberarFotoUrl();
  }

  resolverAlertaSeleccionada(accion: AccionResolucionAlerta): void {
    if (!this.alertaSeleccionada || this.resolviendoAlerta) {
      return;
    }

    this.resolviendoAlerta = true;
    this.alertaService.resolverAlerta(
      this.alertaSeleccionada.id,
      accion,
      this.observacionSupervisor.trim() || undefined
    ).pipe(finalize(() => this.cambio.markForCheck())).subscribe({
      next: () => {
        this.resolviendoAlerta = false;
        this.cerrarPanelAlerta();
        this.cargarAlertas();
        this.cargarTrabajos();
      },
      error: error => {
        this.resolviendoAlerta = false;
        this.mensajeError = 'Error al resolver la alerta.';
        console.error(error);
      }
    });
  }

  esAlertaMedidor(alerta: AlertaDiscrepancia | null): boolean {
    return !!alerta && (alerta.tipo_alerta === 'MEDIDOR_DISCREPANTE' || alerta.tipo_alerta === 'MEDIDOR_NUEVO');
  }

  conteoTab(clave: string): number {
    if (clave === 'ALERTAS') {
      return this.pendientesAlertas;
    }
    return this.conteos ? (this.conteos[clave] ?? 0) : 0;
  }

  private liberarFotoUrl(): void {
    this.consultaFoto?.unsubscribe();
    this.cargandoFoto = false;
    if (this.fotoObjectUrl) {
      URL.revokeObjectURL(this.fotoObjectUrl);
      this.fotoObjectUrl = null;
    }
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
