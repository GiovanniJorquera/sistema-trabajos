import { Component } from '@angular/core';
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
  archivoSeleccionado: File | null = null;
  cargando: boolean = false;
  mensajeExito: string = '';
  mensajeError: string = '';
  resumenImportacion: any = null;
  tipoSeleccionado: 'CORTE' | 'REPOSICION' | 'LECTURA' = 'CORTE';

  constructor(
    private importacionService: ImportacionService,
    private authService: AuthService,
    private router: Router
  ) {}

  onArchivoSeleccionado(event: any): void {
    const archivo = event.target.files[0];
    if (archivo) {
      const extension = archivo.name.split('.').pop()?.toLowerCase();
      if (extension === 'xlsx' || extension === 'xls') {
        this.archivoSeleccionado = archivo;
        this.mensajeError = '';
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
    this.resumenImportacion = null;

    this.importacionService.subirExcel(
      this.archivoSeleccionado,
      this.tipoSeleccionado
    ).pipe(
      finalize(() => {
        this.cargando = false;
      })
    ).subscribe({
      next: (respuesta) => {
        if (respuesta.success) {
          this.mensajeExito = respuesta.message || 'Archivo procesado correctamente.';
          this.resumenImportacion = respuesta.resumen || null;
          this.archivoSeleccionado = null;
        } else {
          this.mensajeError = respuesta.message || 'Ocurrió un error al procesar el archivo.';
        }
      },
      error: (err) => {
        this.mensajeError = err.error?.message || 'Error de conexión al subir el archivo.';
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