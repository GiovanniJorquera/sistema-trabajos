import { Injectable, inject } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { Observable } from 'rxjs';
import { environment } from '../../../environments/environment';

export type TipoImportacion = 'CORTE' | 'REPOSICION' | 'LECTURA';

export interface ResumenImportacion {
  total?: number;
  total_filas?: number;
  procesados?: number;
  insertados?: number;
  actualizados?: number;
  protegidos?: number;
  observaciones?: number;
  registros_validos?: number;
  registros_error?: number;
  completados?: number;
  fallidos?: number;
  pendientes?: number;
  por_revisar?: number;
}

export interface RespuestaImportacion {
  success: boolean;
  message?: string;
  archivo?: string;
  tipo?: TipoImportacion;
  importacion_id?: number;
  resumen?: ResumenImportacion;
}

@Injectable({ providedIn: 'root' })
export class ImportacionService {
  private readonly http = inject(HttpClient);
  private readonly apiUrl = `${environment.apiUrl}/importaciones`;

  comprobarConexion(): Observable<unknown> {
    return this.http.get(`${environment.apiUrl}/health`);
  }

  subirExcel(archivo: File, tipo: TipoImportacion): Observable<RespuestaImportacion> {
    return this.enviar('preview', archivo, tipo);
  }

  validarExcel(archivo: File, tipo: TipoImportacion): Observable<RespuestaImportacion> {
    return this.enviar('validar', archivo, tipo);
  }

  private enviar(ruta: string, archivo: File, tipo: TipoImportacion): Observable<RespuestaImportacion> {
    const formData = new FormData();
    formData.append('archivo', archivo);
    formData.append('tipo', tipo);
    return this.http.post<RespuestaImportacion>(`${this.apiUrl}/${ruta}`, formData);
  }
}
