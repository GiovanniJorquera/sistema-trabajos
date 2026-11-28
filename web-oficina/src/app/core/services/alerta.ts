import { Injectable } from '@angular/core';
import { HttpClient, HttpParams } from '@angular/common/http';
import { Observable } from 'rxjs';
import { environment } from '../../../environments/environment';

export interface AlertaDiscrepancia {
  id: number;
  trabajo_id: number;
  importacion_id?: number | null;
  lectura_ocr_id?: number | null;
  tipo_alerta: 'MEDIDOR_DISCREPANTE' | 'MEDIDOR_NUEVO' | 'CONFLICTO_RESULTADO' | 'CONFLICTO_CUADRILLA';
  estado: 'PENDIENTE' | 'RESUELTA' | 'DESCARTADA';
  valor_excel: string | null;
  valor_terreno: string | null;
  resolucion?: string | null;
  observacion_supervisor?: string | null;
  resuelto_por_usuario_id?: number | null;
  resuelto_en?: string | null;
  created_at?: string;
  cuenta_contrato?: string | null;
  aviso?: string | null;
  tipo?: string | null;
  direccion?: string | null;
  localidad?: string | null;
  medidor?: string | null;
  resultado?: string | null;
  accion?: string | null;
  origen_cierre?: string | null;
  cerrado_en?: string | null;
  numero_sello?: string | null;
  cuadrilla_id?: number | null;
  cuadrilla_nombre?: string | null;
  trabajador_id?: number | null;
  trabajador_nombre?: string | null;
  foto_url?: string | null;
  indice_consumo?: string | null;
  indice_ocr_sugerido?: string | null;
  medidor_detectado?: string | null;
  gps_lat?: number | null;
  gps_lng?: number | null;
  capturado_en?: string | null;
  lectura_observacion?: string | null;
}

export interface FiltrosAlertas {
  estado?: string;
  tipo_alerta?: string;
}

export interface RespuestaAlertas {
  success: boolean;
  pendientes: number;
  total: number;
  data: AlertaDiscrepancia[];
}

export type AccionResolucionAlerta =
  | 'APROBAR_MEDIDOR'
  | 'DESCARTAR'
  | 'MANTENER_TERRENO'
  | 'ACEPTAR_EXCEL'
  | 'REABRIR_TRABAJO';

@Injectable({
  providedIn: 'root'
})
export class AlertaService {
  private apiUrl = `${environment.apiUrl}/alertas`;

  constructor(private http: HttpClient) {}

  obtenerAlertas(filtros: FiltrosAlertas = {}): Observable<RespuestaAlertas> {
    let params = new HttpParams();
    if (filtros.estado) params = params.set('estado', filtros.estado);
    if (filtros.tipo_alerta) params = params.set('tipo_alerta', filtros.tipo_alerta);

    return this.http.get<RespuestaAlertas>(this.apiUrl, { params });
  }

  resolverAlerta(
    id: number,
    accion: AccionResolucionAlerta,
    observacion_supervisor?: string
  ): Observable<{ success: boolean; alerta: any }> {
    return this.http.post<{ success: boolean; alerta: any }>(
      `${this.apiUrl}/${id}/resolver`,
      {
        accion,
        observacion_supervisor: observacion_supervisor || undefined
      }
    );
  }

  obtenerFotoEvidencia(fotoUrl: string): Observable<Blob> {
    const cleanPath = fotoUrl.replace(/^\/+/, '');
    return this.http.get(`${environment.apiUrl}/evidencias/${cleanPath}`, {
      responseType: 'blob'
    });
  }
}
