import { Component, ChangeDetectorRef, inject } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { Router } from '@angular/router';
import { finalize } from 'rxjs';
import { ImportacionService } from '../../../core/services/importacion';
import { AuthService } from '../../../core/services/auth';

@Component({
  selector: 'app-importacion',
  standalone: true,
  imports: [CommonModule, FormsModule],
  templateUrl: './importacion.html',
  styleUrls: ['./importacion.scss']
})
export class ImportacionComponent {
  private readonly cambio = inject(ChangeDetectorRef);
  archivoSeleccionado: File | null = null;
  cargando: boolean = false;
  mensajeExito: string = '';
  mensajeError: string = '';
  importacionParcial = false;
  resumenImportacion: any = null;
  tipoSeleccionado: 'CORTE' | 'REPOSICION' | 'LECTURA' = 'CORTE';
  tipoImportado: 'CORTE' | 'REPOSICION' | 'LECTURA' | null = null;

  constructor(
    private importacionService: ImportacionService,
    private authService: AuthService,
    private router: Router
  ) {}

  onArchivoSeleccionado(event: Event): void {
    const input = event.target as HTMLInputElement;
    const archivo = input.files?.[0] ?? null;
    this.archivoSeleccionado = null;
    this.mensajeExito = '';
    this.mensajeError = '';
    this.importacionParcial = false;
    this.resumenImportacion = null;
    this.tipoImportado = null;

    if (archivo) {
      const extension = archivo.name.split('.').pop()?.toLowerCase();
      if (extension === 'xlsx' || extension === 'xls') {
        this.archivoSeleccionado = archivo;
      } else {
        this.archivoSeleccionado = null;
        this.mensajeError = 'Por favor selecciona un archivo de Excel válido (.xlsx o .xls)';
      }
    }
  }

  subirArchivo(): void {
    if (!this.archivoSeleccionado) return;

    this.cargando = true;
    this.mensajeExito = '';
    this.mensajeError = '';
    this.importacionParcial = false;
    this.resumenImportacion = null;
    this.tipoImportado = null;

    this.importacionService.subirExcel(
      this.archivoSeleccionado,
      this.tipoSeleccionado
    ).pipe(
      finalize(() => {
        this.cargando = false;
        this.cambio.markForCheck();
      })
    ).subscribe({
      next: (respuesta) => {
        if (respuesta.success) {
          this.resumenImportacion = respuesta.resumen || null;
          this.tipoImportado = this.tipoSeleccionado;
          if (this.resumenImportacion) {
            const validos = this.resumenImportacion.registros_validos
              ?? (this.tipoImportado === 'LECTURA'
                ? this.resumenImportacion.procesados
                : (this.resumenImportacion.total ?? 0) - (this.resumenImportacion.con_errores ?? 0))
              ?? 0;
            const errores = this.resumenImportacion.registros_error
              ?? this.resumenImportacion.omitidos
              ?? this.resumenImportacion.errores
              ?? this.resumenImportacion.con_errores
              ?? 0;
            this.importacionParcial = errores > 0;
            this.mensajeExito = errores > 0
              ? `Importación parcial: ${validos} registros válidos y ${errores} ${errores === 1 ? 'fila con error' : 'filas con errores'}.`
              : `¡Archivo importado con éxito! ${validos} ${validos === 1 ? 'registro válido' : 'registros válidos'}.`;
          } else {
            this.mensajeExito = respuesta.message || 'Archivo procesado correctamente.';
          }
          this.archivoSeleccionado = null;
        } else {
          this.mensajeError = respuesta.message || 'Ocurrió un error al procesar el archivo.';
          this.resumenImportacion = respuesta.resumen || null;
          this.tipoImportado = this.tipoSeleccionado;
        }
      },
      error: (err) => {
        const detalle = typeof err.error === 'string'
          ? err.error
          : err.error?.message || err.error?.error?.message;
        this.mensajeError = detalle
          || (err.status === 0
            ? 'No se pudo conectar con el servidor. Comprueba tu conexión e inténtalo nuevamente.'
            : `No se pudo importar el archivo${err.status ? ` (HTTP ${err.status})` : ''}.`);
        this.resumenImportacion = err.error?.resumen || null;
        this.tipoImportado = this.resumenImportacion ? this.tipoSeleccionado : null;
        console.error(err);
      }
    });
  }

  cerrarSesion(): void {
    this.authService.logout();
    this.router.navigate(['/login']);
  }

  volverATrabajos(): void {
    this.router.navigate(['/trabajos']);
  }
}
