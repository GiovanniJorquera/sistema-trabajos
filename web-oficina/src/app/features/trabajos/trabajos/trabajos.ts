import { Component, OnInit, ChangeDetectorRef, HostListener } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { Router, RouterLink, ActivatedRoute } from '@angular/router';
import { TrabajoService, CuadrillaCarga } from '../../../core/services/trabajo';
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
    { clave: 'ALL', etiqueta: 'Todos', color: 'blue' },
    { clave: 'PENDIENTES', etiqueta: 'Pendientes', color: 'amber' },
    { clave: 'CORTE', etiqueta: 'Cortes', color: 'rose' },
    { clave: 'REPOSICION', etiqueta: 'Reposiciones', color: 'emerald' },
    { clave: 'FALLIDAS', etiqueta: 'Fallidas', color: 'slate' }
  ];

  vistaActual = 'ALL';
  trabajos: any[] = [];
  totalTrabajos = 0;
  conteos: Record<string, number> | null = null;
  limite = 50;
  offset = 0;
  cargando = false;
  mensajeError = '';
  usuarioActual: any = null;

  // Cuadrillas activas con métricas de carga y datos de líder
  cuadrillasConCarga: CuadrillaCarga[] = [];
  cargandoCuadrillas = false;

  // Selección individual para panel inspector de detalle
  trabajoSeleccionado: any = null;
  textoBusqueda = '';
  avisoCopiado = false;

  // Asignación individual en inspector
  cuadrillaSeleccionadaIndividual: number | null = null;
  guardandoIndividual = false;
  mensajeExitoIndividual = '';
  mensajeErrorIndividual = '';

  // Selección múltiple para despacho masivo (Checkboxes + Floating Dispatch Dock)
  seleccionadosIds: Set<number> = new Set<number>();
  modalDespachoAbierto = false;
  despachandoMasivo = false;
  mensajeExitoMasivo = '';
  mensajeErrorMasivo = '';

  filtros = {
    fecha_desde: '',
    fecha_hasta: '',
    cuadrilla_id: ''
  };

  // =========================================================================
  // GESTIÓN DE EXPORTACIÓN DE PLANILLA DE CIERRE (ISSUE 04)
  // =========================================================================
  Math = Math;
  modalExportarAbierto = false;
  exportandoSimulado = false;
  mensajeExitoExportacion = '';

  columnasOpcionales = {
    coordenadasGps: true,
    auditoriaEvidencia: true,
    observacionesTecnicas: true,
    cuadrillaLider: true
  };

  exportParams = {
    fecha: new Date().toISOString().substring(0, 10),
    alcance: 'EJECUTADOS', // 'EJECUTADOS' | 'TODOS'
    tipo: 'TODOS',
    cuadrilla_id: ''
  };

  constructor(
    private trabajoService: TrabajoService,
    private authService: AuthService,
    private router: Router,
    private cdr: ChangeDetectorRef
  ) {}

  ngOnInit(): void {
    this.authService.usuarioActual$.subscribe(user => {
      this.usuarioActual = user;
    });

    this.cargarTrabajos();
    this.cargarCuadrillas();
  }

  cargarCuadrillas(): void {
    this.cargandoCuadrillas = true;
    this.trabajoService.obtenerCargaCuadrillas().subscribe({
      next: res => {
        this.cargandoCuadrillas = false;
        if (res.success && Array.isArray(res.data)) {
          this.cuadrillasConCarga = res.data;
        }
        this.cdr.detectChanges();
      },
      error: () => {
        this.cargandoCuadrillas = false;
        this.cdr.detectChanges();
      }
    });
  }

  cargarTrabajos(): void {
    this.cargando = true;
    this.mensajeError = '';

    const vistaParam = (this.vistaActual === 'ALL' || !this.vistaActual) ? undefined : this.vistaActual;

    this.trabajoService.obtenerTrabajos({
      vista: vistaParam,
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

        // Si hay trabajos cargados, ajustar automáticamente la fecha de exportación al lote actual
        if (this.trabajos.length > 0 && this.trabajos[0].fecha && (!this.exportParams.fecha || this.exportParams.fecha === new Date().toISOString().substring(0, 10))) {
          this.exportParams.fecha = this.trabajos[0].fecha;
        }

        // Mantener selección si existe en los nuevos datos
        if (this.trabajoSeleccionado) {
          const match = this.trabajos.find(t => t.id === this.trabajoSeleccionado.id);
          this.trabajoSeleccionado = match || null;
          if (this.trabajoSeleccionado) {
            this.cuadrillaSeleccionadaIndividual = this.trabajoSeleccionado.cuadrilla_id || null;
          }
        }
        this.cdr.detectChanges();
      },
      error: error => {
        this.cargando = false;
        this.trabajos = [];
        this.totalTrabajos = 0;
        this.conteos = null;
        this.trabajoSeleccionado = null;
        this.mensajeError = 'Error al obtener el listado de trabajos.';
        console.error(error);
        this.cdr.detectChanges();
      }
    });
  }

  cambiarVista(vista: string): void {
    if (this.vistaActual !== vista) {
      this.vistaActual = vista;
      this.offset = 0;
      this.limpiarSeleccion();
      this.cargarTrabajos();
    }
  }

  cambiarFiltros(): void {
    this.offset = 0;
    this.limpiarSeleccion();
    this.cargarTrabajos();
  }

  limpiarFiltros(): void {
    this.filtros = { fecha_desde: '', fecha_hasta: '', cuadrilla_id: '' };
    this.textoBusqueda = '';
    this.offset = 0;
    this.limpiarSeleccion();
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
      this.cuadrillaSeleccionadaIndividual = null;
      this.mensajeExitoIndividual = '';
      this.mensajeErrorIndividual = '';
    } else {
      this.trabajoSeleccionado = t;
      this.cuadrillaSeleccionadaIndividual = t.cuadrilla_id || null;
      this.mensajeExitoIndividual = '';
      this.mensajeErrorIndividual = '';
    }
    this.cdr.detectChanges();
  }

  cerrarDetalle(): void {
    this.trabajoSeleccionado = null;
    this.cuadrillaSeleccionadaIndividual = null;
    this.mensajeExitoIndividual = '';
    this.mensajeErrorIndividual = '';
    this.cdr.detectChanges();
  }

  // ==========================================
  // ASIGNACIÓN INDIVIDUAL EN INSPECTOR
  // ==========================================
  guardarAsignacionIndividual(): void {
    if (!this.trabajoSeleccionado) return;

    this.guardandoIndividual = true;
    this.mensajeExitoIndividual = '';
    this.mensajeErrorIndividual = '';
    this.cdr.detectChanges();

    const trabajoId = this.trabajoSeleccionado.id;
    const nuevaCuadrillaId = this.cuadrillaSeleccionadaIndividual ? Number(this.cuadrillaSeleccionadaIndividual) : null;

    this.trabajoService.asignarCuadrilla(trabajoId, nuevaCuadrillaId).subscribe({
      next: res => {
        this.guardandoIndividual = false;
        if (res.success && res.data) {
          const act = res.data;
          this.trabajoSeleccionado.cuadrilla_id = act.cuadrilla_id;
          this.trabajoSeleccionado.cuadrilla_nombre = act.cuadrilla_nombre;
          this.trabajoSeleccionado.cuadrilla_lider_id = act.cuadrilla_lider_id;
          this.trabajoSeleccionado.cuadrilla_lider_nombre = act.cuadrilla_lider_nombre;

          // Actualizar en la lista local
          const idx = this.trabajos.findIndex(t => t.id === trabajoId);
          if (idx !== -1) {
            this.trabajos[idx] = { ...this.trabajos[idx], ...act };
          }

          this.mensajeExitoIndividual = nuevaCuadrillaId
            ? `Asignado a ${act.cuadrilla_nombre || 'Cuadrilla'}`
            : 'Trabajo desasignado correctamente';

          this.cargarCuadrillas();
          this.cdr.detectChanges();
          setTimeout(() => {
            this.mensajeExitoIndividual = '';
            this.cdr.detectChanges();
          }, 3500);
        }
      },
      error: err => {
        this.guardandoIndividual = false;
        this.mensajeErrorIndividual = err.error?.message || 'Error al asignar la cuadrilla';
        this.cdr.detectChanges();
        setTimeout(() => {
          this.mensajeErrorIndividual = '';
          this.cdr.detectChanges();
        }, 5000);
      }
    });
  }

  // ==========================================
  // GESTIÓN DE SELECCIÓN MÚLTIPLE (CHECKBOXES)
  // ==========================================
  toggleSeleccion(id: number, event?: Event): void {
    if (event) {
      event.stopPropagation();
    }
    if (this.seleccionadosIds.has(id)) {
      this.seleccionadosIds.delete(id);
    } else {
      this.seleccionadosIds.add(id);
    }
    this.cdr.detectChanges();
  }

  toggleSeleccionarTodos(): void {
    if (this.estanTodosSeleccionados()) {
      this.limpiarSeleccion();
    } else {
      this.trabajos.forEach(t => this.seleccionadosIds.add(t.id));
    }
    this.cdr.detectChanges();
  }

  estanTodosSeleccionados(): boolean {
    return this.trabajos.length > 0 && this.trabajos.every(t => this.seleccionadosIds.has(t.id));
  }

  hayAlgunoSeleccionado(): boolean {
    return this.seleccionadosIds.size > 0;
  }

  limpiarSeleccion(): void {
    this.seleccionadosIds.clear();
    this.modalDespachoAbierto = false;
    this.mensajeExitoMasivo = '';
    this.mensajeErrorMasivo = '';
    this.cdr.detectChanges();
  }

  get resumenSeleccion() {
    const items = this.trabajos.filter(t => this.seleccionadosIds.has(t.id));
    const total = this.seleccionadosIds.size;
    let cortes = 0;
    let reposiciones = 0;
    const mapaComunas: Record<string, number> = {};

    items.forEach(t => {
      if (t.tipo === 'CORTE') cortes++;
      else if (t.tipo === 'REPOSICION') reposiciones++;
      const c = t.comuna || 'Sin comuna';
      mapaComunas[c] = (mapaComunas[c] || 0) + 1;
    });

    const comunas = Object.entries(mapaComunas).map(([nombre, cantidad]) => ({ nombre, cantidad }));

    return { total, cortes, reposiciones, comunas };
  }

  // ==========================================
  // DESPACHO MASIVO (FLOATING DOCK + MODAL SHEET)
  // ==========================================
  abrirModalDespacho(): void {
    if (this.seleccionadosIds.size === 0) return;
    this.modalDespachoAbierto = true;
    this.mensajeErrorMasivo = '';
    this.cdr.detectChanges();
  }

  cerrarModalDespacho(): void {
    this.modalDespachoAbierto = false;
    this.mensajeErrorMasivo = '';
    this.cdr.detectChanges();
  }

  ejecutarDespachoMasivo(cuadrillaId: number | null): void {
    const cId = cuadrillaId ? Number(cuadrillaId) : null;
    const ids = Array.from(this.seleccionadosIds);

    if (ids.length === 0) return;

    this.despachandoMasivo = true;
    this.mensajeExitoMasivo = '';
    this.mensajeErrorMasivo = '';
    this.cdr.detectChanges();

    this.trabajoService.asignarCuadrillaMasivo(ids, cId).subscribe({
      next: () => {
        this.despachandoMasivo = false;
        this.modalDespachoAbierto = false;

        const cuadrillaObj = this.cuadrillasConCarga.find(c => c.id === cId);
        const cuadrillaNombre = cuadrillaObj ? cuadrillaObj.nombre : (cId ? 'Cuadrilla' : 'Sin asignar');
        const cuadrillaLider = cuadrillaObj?.lider_nombre || null;

        // Actualizar localmente los registros seleccionados
        this.trabajos.forEach(t => {
          if (this.seleccionadosIds.has(t.id)) {
            t.cuadrilla_id = cId;
            t.cuadrilla_nombre = cuadrillaNombre;
            t.cuadrilla_lider_nombre = cuadrillaLider;
          }
        });

        if (this.trabajoSeleccionado && this.seleccionadosIds.has(this.trabajoSeleccionado.id)) {
          this.trabajoSeleccionado.cuadrilla_id = cId;
          this.trabajoSeleccionado.cuadrilla_nombre = cuadrillaNombre;
          this.trabajoSeleccionado.cuadrilla_lider_nombre = cuadrillaLider;
        }

        this.mensajeExitoMasivo = `${ids.length} trabajos despachados con éxito a ${cuadrillaNombre}`;
        this.seleccionadosIds.clear();
        this.cargarCuadrillas();
        this.cdr.detectChanges();

        setTimeout(() => {
          this.mensajeExitoMasivo = '';
          this.cdr.detectChanges();
        }, 4500);
      },
      error: err => {
        this.despachandoMasivo = false;
        this.mensajeErrorMasivo = err.error?.message || 'Error al despachar trabajos masivamente';
        this.cdr.detectChanges();
        setTimeout(() => {
          this.mensajeErrorMasivo = '';
          this.cdr.detectChanges();
        }, 5000);
      }
    });
  }

  get totalPages(): number {
    return Math.ceil(this.totalTrabajos / this.limite) || 1;
  }

  get currentPage(): number {
    return Math.floor(this.offset / this.limite) + 1;
  }

  get totalGeneral(): number {
    if (this.conteos) {
      return (Number(this.conteos['PENDIENTES']) || 0) +
             (Number(this.conteos['CORTE']) || 0) +
             (Number(this.conteos['REPOSICION']) || 0) +
             (Number(this.conteos['FALLIDAS']) || 0);
    }
    return this.totalTrabajos || 0;
  }

  getPorcentaje(clave: string): string {
    const total = this.totalGeneral;
    if (!total || !this.conteos || !this.conteos[clave]) return '0.0';
    return ((Number(this.conteos[clave]) / total) * 100).toFixed(1);
  }

  getNombreVistaActual(): string {
    switch (this.vistaActual) {
      case 'PENDIENTES': return 'Pendientes por ruta';
      case 'CORTE': return 'Cortes realizados';
      case 'REPOSICION': return 'Reposiciones efectivas';
      case 'FALLIDAS': return 'Fallidas / Impedimentos';
      default: return 'Todos los registros';
    }
  }

  get trabajosFiltrados(): any[] {
    return this.trabajos;
  }

  copiarAviso(t: any): void {
    if (!t) return;
    const datos = `Aviso: ${t.aviso || 'N/A'} | Cuenta: ${t.cuenta_contrato || 'N/A'} | Dirección: ${t.direccion || 'N/A'} | Comuna: ${t.comuna || 'N/A'}`;
    if (navigator?.clipboard?.writeText) {
      navigator.clipboard.writeText(datos);
      this.avisoCopiado = true;
      setTimeout(() => {
        this.avisoCopiado = false;
      }, 2500);
    }
  }

  cerrarSesion(): void {
    this.authService.logout();
    this.router.navigate(['/login']);
  }

  // =========================================================================
  // EXPORTACIÓN OFICIAL DE PLANILLA DE CIERRE (ISSUE 04 - ADR 0003)
  // =========================================================================

  abrirModalExportar(): void {
    this.modalExportarAbierto = true;
    this.cdr.detectChanges();
  }

  cerrarModalExportar(): void {
    this.modalExportarAbierto = false;
    this.cdr.detectChanges();
  }

  setExportFechaHoy(): void {
    this.exportParams.fecha = new Date().toISOString().substring(0, 10);
  }

  setExportFechaAyer(): void {
    const d = new Date();
    d.setDate(d.getDate() - 1);
    this.exportParams.fecha = d.toISOString().substring(0, 10);
  }

  setExportFechaPlanilla(): void {
    if (this.trabajos.length > 0 && this.trabajos[0].fecha) {
      this.exportParams.fecha = this.trabajos[0].fecha;
    }
  }

  setExportFechaTodas(): void {
    this.exportParams.fecha = 'TODAS';
  }

  descargarPlanillaCierreReal(): void {
    this.exportandoSimulado = true;
    this.cdr.detectChanges();

    this.trabajoService.exportarPlanillaCierre({
      fecha: this.exportParams.fecha,
      alcance: this.exportParams.alcance,
      tipo: this.exportParams.tipo,
      cuadrilla_id: this.exportParams.cuadrilla_id || undefined
    }).subscribe({
      next: (blob: Blob) => {
        this.exportandoSimulado = false;
        const nombreArchivo = `cierre_operaciones_${this.exportParams.fecha}.xlsx`;

        // Generar descarga en el navegador
        const url = window.URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = nombreArchivo;
        document.body.appendChild(a);
        a.click();
        document.body.removeChild(a);
        window.URL.revokeObjectURL(url);

        const totalFilas = this.getEstimadoTotalExport();
        this.mensajeExitoExportacion = `✓ Planilla descargada con éxito: ${nombreArchivo} (${totalFilas} registros)`;
        this.cerrarModalExportar();
        this.cdr.detectChanges();

        setTimeout(() => {
          this.mensajeExitoExportacion = '';
          this.cdr.detectChanges();
        }, 5000);
      },
      error: err => {
        this.exportandoSimulado = false;
        console.error('Error al descargar planilla de cierre:', err);
        this.cdr.detectChanges();
      }
    });
  }

  // Métricas para previsualización Bento y Analytics
  getEstimadoCompletados(): number {
    const cortes = Number(this.conteos?.['CORTE']) || 0;
    const repos = Number(this.conteos?.['REPOSICION']) || 0;
    return cortes + repos;
  }

  getEstimadoFallidos(): number {
    return Number(this.conteos?.['FALLIDAS']) || 0;
  }

  getEstimadoPendientes(): number {
    return Number(this.conteos?.['PENDIENTES']) || 0;
  }

  getEstimadoTotalExport(): number {
    if (this.exportParams.alcance === 'EJECUTADOS') {
      return this.getEstimadoCompletados() + this.getEstimadoFallidos();
    }
    return this.totalGeneral;
  }

  getTasaEfectividad(): string {
    const totalGestionados = this.getEstimadoCompletados() + this.getEstimadoFallidos();
    if (!totalGestionados) return '0.0';
    return ((this.getEstimadoCompletados() / totalGestionados) * 100).toFixed(1);
  }
}