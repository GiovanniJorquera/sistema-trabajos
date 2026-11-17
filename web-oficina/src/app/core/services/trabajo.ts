import { Injectable } from '@angular/core';
import { HttpClient, HttpParams } from '@angular/common/http';
import { Observable } from 'rxjs';
import { environment } from '../../../environments/environment';

export interface FiltrosTrabajos {
  vista?: string;
  tipo?: string;
  resultado?: string;
  busqueda?: string;
  fecha_desde?: string;
  fecha_hasta?: string;
  cuadrilla_id?: string;
  limit?: number;
  offset?: number;
}

export interface CuadrillaCarga {
  id: number;
  nombre: string;
  activa: boolean;
  lider_id: number | null;
  lider_nombre: string | null;
  total_trabajadores: number;
  trabajos_pendientes: number;
  total_trabajos_asignados: number;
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
    if (filtros.tipo) params = params.set('tipo', filtros.tipo);
    if (filtros.resultado) params = params.set('resultado', filtros.resultado);
    if (filtros.busqueda) params = params.set('busqueda', filtros.busqueda.trim());
    if (filtros.fecha_desde) params = params.set('fecha_desde', filtros.fecha_desde);
    if (filtros.fecha_hasta) params = params.set('fecha_hasta', filtros.fecha_hasta);
    if (filtros.cuadrilla_id) params = params.set('cuadrilla', filtros.cuadrilla_id);
    if (filtros.limit !== undefined) params = params.set('limit', filtros.limit);
    if (filtros.offset !== undefined) params = params.set('offset', filtros.offset);

    return this.http.get<RespuestaTrabajos>(this.apiUrl, { params });
  }

  obtenerCargaCuadrillas(): Observable<{ success: boolean; total: number; data: CuadrillaCarga[] }> {
    return this.http.get<{ success: boolean; total: number; data: CuadrillaCarga[] }>(`${this.apiUrl}/cuadrillas-carga`);
  }

  asignarCuadrilla(trabajoId: number, cuadrillaId: number | null): Observable<{ success: boolean; message: string; data: any }> {
    return this.http.put<{ success: boolean; message: string; data: any }>(`${this.apiUrl}/${trabajoId}/cuadrilla`, {
      cuadrilla_id: cuadrillaId
    });
  }

  asignarCuadrillaMasivo(trabajoIds: number[], cuadrillaId: number | null): Observable<{ success: boolean; message: string; data: any }> {
    return this.http.post<{ success: boolean; message: string; data: any }>(`${this.apiUrl}/asignar-masivo`, {
      trabajo_ids: trabajoIds,
      cuadrilla_id: cuadrillaId
    });
  }

  exportarPlanillaCierre(filtros: { fecha?: string; tipo?: string; alcance?: string; cuadrilla_id?: string }): Observable<Blob> {
    let params = new HttpParams();
    if (filtros.fecha) params = params.set('fecha', filtros.fecha);
    if (filtros.tipo && filtros.tipo !== 'TODOS') params = params.set('tipo', filtros.tipo);
    if (filtros.alcance) params = params.set('alcance', filtros.alcance);
    if (filtros.cuadrilla_id) params = params.set('cuadrilla_id', filtros.cuadrilla_id);

    return this.http.get(`${this.apiUrl}/exportar-cierre`, {
      params,
      responseType: 'blob'
    });
  }
}
