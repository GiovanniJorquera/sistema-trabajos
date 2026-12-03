import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { Subscription, catchError, finalize, forkJoin, of } from 'rxjs';
import { AbrirModal } from '../../../shared/abrir-modal.directive';
import { OficinaLayout } from '../../../shared/oficina-layout';
import { TrabajosKpi } from './trabajos-kpi';
import { TrabajoOficina, TrabajosTabla, permiteDespacho } from './trabajos-tabla';
import { PanelDespacho } from './panel-despacho';
import { Component, OnDestroy, OnInit, ChangeDetectorRef, DestroyRef, inject } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { Router } from '@angular/router';
import { CuadrillaCarga, TrabajoService } from '../../../core/services/trabajo';
import {
  AccionResolucionAlerta,
  AlertaDiscrepancia,
  AlertaService
} from '../../../core/services/alerta';
import { AuthService } from '../../../core/services/auth';

@Component({
  selector: 'app-trabajos',
  standalone: true,
  imports: [CommonModule, FormsModule, OficinaLayout, PanelDespacho, AbrirModal, TrabajosTabla, TrabajosKpi],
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
  trabajos: TrabajoOficina[] = [];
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
  inspeccion: TrabajoOficina | null = null;
  cuadrillas: CuadrillaCarga[] | null = null;
  apiDisponible: boolean | null = null;
  private consultaCuadrillas?: Subscription;
  private readonly destroy = inject(DestroyRef);
  private consultaAlertas?: Subscription;
  private activadorInspector: HTMLElement | null = null;
  despacho: number[] = [];
  mensajeDespacho = '';
  private consulta?: Subscription;
  private consultaFoto?: Subscription;

  get soloAlertas(): boolean { return this.usuarioActual?.rol === 'OFICINA'; }
  get puedeDespachar(): boolean { return this.usuarioActual?.rol === 'ADMIN'; }
  get puedeRevisar(): boolean { return ['ADMIN', 'OFICINA'].includes(this.usuarioActual?.rol); }

  get totalGeneral(): number | null { return this.conteos?.['ALL'] ?? null; }

  get filtrosSidebar() {
    const etiquetas = ['Todos los trabajos', 'Pendientes por ruta', 'Cortes realizados', 'Reposiciones efectivas', 'Fallidas / Impedimentos', 'Alertas pendientes'];
    const colores = ['blue', 'amber', 'rose', 'emerald', 'slate', 'alerta'];
    return this.vistas.map(({ clave }, i) => ({
      clave, etiqueta: etiquetas[i], color: colores[i], total: this.conteoTab(clave)
    })).filter(item => item.clave === 'ALERTAS' ? this.puedeRevisar : !this.soloAlertas);
  }

  get tituloVista(): string {
    if (this.vistaActual === 'ALL') return 'Todos los registros';
    return this.filtrosSidebar.find(vista => vista.clave === this.vistaActual)?.etiqueta || 'Trabajos en terreno';
  }

  get descripcionVista(): string {
    if (this.vistaActual === 'ALERTAS') return 'Revisión de discrepancias entre Excel y terreno.';
    return 'Seguimiento de cortes, reposiciones y lecturas en terreno.';
  }

  get hayFiltros(): boolean {
    return Boolean(this.busqueda || Object.values(this.filtros).some(Boolean)
      || (this.vistaActual === 'ALL' && this.resultado)
      || (this.vistaActual === 'ALERTAS' && (this.filtroTipoAlerta || this.filtroEstadoAlerta !== 'PENDIENTE')));
  }

  buscarGlobal(): void {
    if (this.vistaActual === 'ALERTAS') this.cambiarVista('ALL');
    else this.cambiarFiltros();
  }

  inspeccionar(trabajo: TrabajoOficina): void {
    if (this.inspeccion?.id === trabajo.id) {
      this.cerrarInspeccion();
      return;
    }
    this.activadorInspector = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    this.inspeccion = trabajo;
  }

  cerrarInspeccion(): void {
    this.inspeccion = null;
    this.activadorInspector?.focus();
    this.activadorInspector = null;
  }

  seleccionarPagina(marcado: boolean): void {
    this.seleccion = new Set(marcado ? this.trabajos.filter(permiteDespacho).map(t => t.id) : []);
  }

  private cargarCuadrillas(): void {
    if (!this.puedeDespachar) return;
    this.consultaCuadrillas?.unsubscribe();
    this.consultaCuadrillas = forkJoin({
      carga: this.trabajoService.obtenerCargaCuadrillas(),
      lideres: this.trabajoService.obtenerLideresCuadrillas().pipe(catchError(() => of({ data: [] })))
    }).pipe(finalize(() => this.cambio.markForCheck())).subscribe({
        next: ({ carga, lideres }) => {
          const nombres = new Map(lideres.data.map(lider => [lider.id, lider.lider_nombre]));
          this.cuadrillas = carga.data.map(cuadrilla => ({
            ...cuadrilla,
            lider_nombre: nombres.get(cuadrilla.id) ?? cuadrilla.lider_nombre
          }));
        },
        error: () => this.cuadrillas = null
      });
  }

  alternarSeleccion(id: number, marcado: boolean): void {
    this.seleccion = new Set(this.seleccion);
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
    this.cargarCuadrillas();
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
  fotoNoDisponible = false;
  fotoAmpliada = false;

  constructor(
    private trabajoService: TrabajoService,
    private alertaService: AlertaService,
    private authService: AuthService,
    private router: Router
  ) {}

  ngOnInit(): void {
    this.authService.usuarioActual$.pipe(takeUntilDestroyed(this.destroy)).subscribe(user => {
      this.usuarioActual = user;
      if (this.soloAlertas) this.vistaActual = 'ALERTAS';
    });
    this.cargarTrabajos();
    if (this.puedeRevisar) this.cargarAlertas();
    this.cargarCuadrillas();
  }

  ngOnDestroy(): void {
    this.consultaAlertas?.unsubscribe();
    this.consultaCuadrillas?.unsubscribe();
    this.consulta?.unsubscribe();
    this.liberarFotoUrl();
  }

  cargarTrabajos(): void {
    if (this.soloAlertas) return;
    this.cargando = true;
    this.mensajeError = '';

    this.consulta?.unsubscribe();
    this.seleccion = new Set();
    this.inspeccion = null;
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
        this.apiDisponible = true;
        this.cargando = false;
        this.trabajos = respuesta.success ? respuesta.data || [] : [];
        this.totalTrabajos = respuesta.success ? respuesta.total : 0;
        this.conteos = respuesta.success ? respuesta.conteos : null;
      },
      error: error => {
        this.apiDisponible = Boolean(error.status);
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
    this.consultaAlertas?.unsubscribe();
    this.consultaAlertas = this.alertaService.obtenerAlertas({
      estado: this.filtroEstadoAlerta || undefined,
      tipo_alerta: this.filtroTipoAlerta || undefined
    }).pipe(finalize(() => this.cambio.markForCheck())).subscribe({
      next: respuesta => {
        this.apiDisponible = true;
        this.cargandoAlertas = false;
        this.alertas = respuesta.success ? respuesta.data || [] : [];
        this.pendientesAlertas = respuesta.success ? respuesta.pendientes ?? 0 : 0;
      },
      error: error => {
        this.apiDisponible = Boolean(error.status);
        this.cargandoAlertas = false;
        this.alertas = [];
        console.error(error);
      }
    });
  }

  cambiarVista(vista: string): void {
    if (this.soloAlertas && vista !== 'ALERTAS') return;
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
        error: error => {
          this.cargandoFoto = false;
          this.fotoObjectUrl = null;
          this.fotoNoDisponible = error.status === 404;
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
    this.fotoNoDisponible = false;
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
