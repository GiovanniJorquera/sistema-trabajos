import { Injectable } from '@angular/core';
import { HttpClient, HttpParams } from '@angular/common/http';
import { Observable } from 'rxjs';
import { environment } from '../../../environments/environment';

export interface FiltrosTrabajos {
  vista?: string;
  fecha_desde?: string;
  fecha_hasta?: string;
  cuadrilla_id?: string;
  tipo?: string;
  limit?: number;
  offset?: number;
}

export interface FiltrosExportacion {
  fecha_desde?: string;
  fecha_hasta?: string;
  tipo?: string;
}

export interface RespuestaTrabajos {
  success: boolean;
  total: number;
  conteos: Record<'PENDIENTES' | 'CORTE' | 'REPOSICION' | 'FALLIDAS', number>;
  limit: number;
  offset: number;
  data: any[];
}

@Injectable({
  providedIn: 'root'
})
export class TrabajoService {
  private apiUrl = `${environment.apiUrl}/trabajos`;

  constructor(private http: HttpClient) {}

  obtenerTrabajos(filtros: FiltrosTrabajos): Observable<RespuestaTrabajos> {
    let params = new HttpParams();

    if (filtros.vista) params = params.set('vista', filtros.vista);
    if (filtros.fecha_desde) params = params.set('fecha_desde', filtros.fecha_desde);
    if (filtros.fecha_hasta) params = params.set('fecha_hasta', filtros.fecha_hasta);
    if (filtros.cuadrilla_id) params = params.set('cuadrilla', filtros.cuadrilla_id);
    if (filtros.tipo) params = params.set('tipo', filtros.tipo);
    if (filtros.limit !== undefined) params = params.set('limit', filtros.limit);
    if (filtros.offset !== undefined) params = params.set('offset', filtros.offset);

    return this.http.get<RespuestaTrabajos>(this.apiUrl, { params });
  }

  exportarNovedades(filtros: FiltrosExportacion = {}): Observable<Blob> {
    let params = new HttpParams();

    if (filtros.fecha_desde) params = params.set('fecha_desde', filtros.fecha_desde);
    if (filtros.fecha_hasta) params = params.set('fecha_hasta', filtros.fecha_hasta);
    if (filtros.tipo) params = params.set('tipo', filtros.tipo);

    return this.http.get(`${this.apiUrl}/exportar`, {
      params,
      responseType: 'blob'
    });
  }
}
