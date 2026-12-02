import { Component, ChangeDetectorRef, DestroyRef, HostListener, OnInit, inject } from '@angular/core';
import { CommonModule } from '@angular/common';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormsModule } from '@angular/forms';
import { Router } from '@angular/router';
import { finalize, timeout } from 'rxjs';
import { ImportacionService, RespuestaImportacion, ResumenImportacion, TipoImportacion } from '../../../core/services/importacion';
import { AuthService } from '../../../core/services/auth';
import { OficinaLayout } from '../../../shared/oficina-layout';

const LIMITE_BYTES = 100 * 1024 * 1024;
const METRICAS: { etiqueta: string; campo: keyof ResumenImportacion; alternativo?: keyof ResumenImportacion }[] = [
  { etiqueta: 'Filas detectadas', campo: 'total', alternativo: 'total_filas' },
  { etiqueta: 'Filas procesadas', campo: 'procesados' },
  { etiqueta: 'Filas válidas', campo: 'registros_validos' },
  { etiqueta: 'Nuevos', campo: 'insertados' },
  { etiqueta: 'Actualizados', campo: 'actualizados' },
  { etiqueta: 'Cierres Android protegidos', campo: 'protegidos' },
  { etiqueta: 'Filas rechazadas', campo: 'registros_error' },
  { etiqueta: 'Filas válidas con observación', campo: 'observaciones' },
  { etiqueta: 'Completados', campo: 'completados' },
  { etiqueta: 'Fallidos', campo: 'fallidos' },
  { etiqueta: 'Pendientes', campo: 'pendientes' },
  { etiqueta: 'Por revisar', campo: 'por_revisar' }
];

@Component({
  selector: 'app-importacion',
  imports: [CommonModule, FormsModule, OficinaLayout],
  templateUrl: './importacion.html',
  styleUrl: './importacion.scss'
})
export class ImportacionComponent implements OnInit {
  private readonly cambio = inject(ChangeDetectorRef);
  private readonly destroy = inject(DestroyRef);
  get sesion$() { return this.authService.usuarioActual$; }
  archivoSeleccionado: File | null = null;
  cargando = false;
  arrastrando = false;
  apiDisponible: boolean | null = null;
  mensajeExito = '';
  mensajeError = '';
  importacionParcial = false;
  resumenImportacion: ResumenImportacion | null = null;
  tipoSeleccionado: TipoImportacion = 'CORTE';
  resultado: { archivo: string; tipo: TipoImportacion; id?: number } | null = null;
  validacion = false;

  constructor(
    private importacionService: ImportacionService,
    private authService: AuthService,
    private router: Router
  ) {}

  ngOnInit(): void {
    this.comprobarConexion();
  }

  @HostListener('window:online')
  comprobarConexion(): void {
    this.apiDisponible = null;
    this.importacionService.comprobarConexion().pipe(
      timeout(5000), takeUntilDestroyed(this.destroy), finalize(() => this.cambio.markForCheck())
    ).subscribe({
      next: () => this.apiDisponible = true,
      error: () => this.apiDisponible = false
    });
  }

  get metricas(): { etiqueta: string; valor: number }[] {
    const resumen = this.resumenImportacion;
    if (!resumen) return [];
    return METRICAS.flatMap(({ etiqueta, campo, alternativo }) => {
      const valor = resumen[campo] ?? (alternativo ? resumen[alternativo] : undefined);
      return typeof valor === 'number' ? [{ etiqueta, valor }] : [];
    });
  }

  get tamanoArchivo(): string {
    const bytes = this.archivoSeleccionado?.size ?? 0;
    if (bytes < 1024) return `${bytes} B`;
    const unidad = bytes < 1024 ** 2 ? 'KiB' : 'MiB';
    const valor = bytes / (unidad === 'KiB' ? 1024 : 1024 ** 2);
    return `${valor.toLocaleString('es-CL', { maximumFractionDigits: 1 })} ${unidad}`;
  }

  onArchivoSeleccionado(event: Event): void {
    const input = event.target as HTMLInputElement;
    this.elegirArchivos(input.files);
    input.value = '';
  }

  sobreZona(event: DragEvent): void {
    event.preventDefault();
    if (event.dataTransfer) event.dataTransfer.dropEffect = this.cargando ? 'none' : 'copy';
    this.arrastrando = !this.cargando;
  }

  soltar(event: DragEvent): void {
    event.preventDefault();
    this.arrastrando = false;
    this.elegirArchivos(event.dataTransfer?.files ?? null);
  }

  elegirArchivos(archivos: ArrayLike<File> | null): void {
    if (this.cargando || !archivos?.length) return;
    if (archivos.length !== 1) {
      this.retirarArchivo();
      this.mensajeError = 'Selecciona una planilla por importación.';
      return;
    }
    const archivo = archivos[0];
    this.retirarArchivo();
    if (!/\.(xlsx|xls)$/i.test(archivo.name)) {
      this.mensajeError = 'Selecciona un archivo de Excel válido (.xlsx o .xls).';
    } else if (!archivo.size || archivo.size > LIMITE_BYTES) {
      this.mensajeError = 'El archivo debe contener datos y tener hasta 100 MiB.';
    } else {
      this.archivoSeleccionado = archivo;
    }
  }

  retirarArchivo(): void {
    if (this.cargando) return;
    this.archivoSeleccionado = null;
    this.restablecerResultado();
  }

  restablecerResultado(): void {
    this.mensajeExito = '';
    this.mensajeError = '';
    this.resumenImportacion = null;
    this.resultado = null;
    this.importacionParcial = false;
  }

  subirArchivo(validar = false): void {
    const archivo = this.archivoSeleccionado;
    if (!archivo || this.cargando) return;
    const tipo = this.tipoSeleccionado;
    this.restablecerResultado();
    this.cargando = true;
    this.validacion = validar;
    const peticion = validar
      ? this.importacionService.validarExcel(archivo, tipo)
      : this.importacionService.subirExcel(archivo, tipo);

    peticion.pipe(takeUntilDestroyed(this.destroy), finalize(() => {
      this.cargando = false;
      this.cambio.markForCheck();
    })).subscribe({
      next: respuesta => {
        this.apiDisponible = true;
        this.mostrarResultado(respuesta, archivo, tipo);
        if (respuesta.success && !validar) this.archivoSeleccionado = null;
      },
      error: error => {
        if (error.status === 0) this.apiDisponible = false;
        this.mostrarResultado({
          success: false,
          resumen: error.error?.resumen,
          message: error.error?.message || (error.status === 0
            ? 'Se perdió la conexión. Comprueba si la operación se completó antes de reintentar.'
            : 'No se pudo procesar la planilla.')
        }, archivo, tipo);
      }
    });
  }

  private mostrarResultado(respuesta: RespuestaImportacion, archivo: File, tipo: TipoImportacion): void {
    this.resumenImportacion = respuesta.resumen ?? null;
    this.resultado = { archivo: respuesta.archivo || archivo.name, tipo: respuesta.tipo || tipo, id: respuesta.importacion_id };
    if (!respuesta.success) {
      this.mensajeError = respuesta.message || 'No se pudo procesar la planilla.';
      return;
    }
    const errores = respuesta.resumen?.registros_error ?? 0;
    const validos = respuesta.resumen?.registros_validos;
    this.importacionParcial = errores > 0;
    const etiquetaValidos = validos === 1 ? 'registro válido' : 'registros válidos';
    this.mensajeExito = validos === undefined ? respuesta.message || 'Planilla procesada.'
      : this.validacion
        ? `Validación completada: ${validos} válidos y ${errores} rechazados. No se guardaron cambios.`
        : errores > 0
          ? `Importación parcial: ${validos} ${etiquetaValidos} y ${errores} ${errores === 1 ? 'fila con error' : 'filas con errores'}.`
          : `Importación completada: ${validos} ${etiquetaValidos}.`;
  }

  cerrarSesion(): void {
    this.authService.logout();
    this.router.navigate(['/login']);
  }
}
