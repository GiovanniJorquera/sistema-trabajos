import { Injectable } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { Observable } from 'rxjs';
import { environment } from '../../../environments/environment';

export interface Usuario {
  id: number;
  nombre_usuario: string;
  rol: 'ADMIN' | 'CONTADOR' | 'TRABAJADOR' | 'OFICINA';
  activo: boolean;
  trabajador_id: number | null;
  trabajador_nombre?: string;
  trabajador_rut?: string;
  cuadrilla_id?: number | null;
  cuadrilla_nombre?: string;
  created_at?: string;
}

export interface RespuestaUsuarios {
  success: boolean;
  total: number;
  data: Usuario[];
}

@Injectable({
  providedIn: 'root'
})
export class UsuarioService {
  private apiUrl = `${environment.apiUrl}/usuarios`;
  private personalUrl = `${environment.apiUrl}/trabajadores`;

  constructor(private http: HttpClient) {}

  listarUsuarios(): Observable<RespuestaUsuarios> {
    return this.http.get<RespuestaUsuarios>(this.apiUrl);
  }

  crearUsuario(datos: {
    nombre_usuario: string;
    password: string;
    rol: string;
    trabajador_id?: number | null;
    activo?: boolean;
  }): Observable<{ success: boolean; message: string; data: Usuario }> {
    return this.http.post<{ success: boolean; message: string; data: Usuario }>(this.apiUrl, datos);
  }

  actualizarUsuario(id: number, datos: {
    nombre_usuario?: string;
    password?: string;
    rol?: string;
    trabajador_id?: number | null;
    activo?: boolean;
  }): Observable<{ success: boolean; message: string }> {
    return this.http.put<{ success: boolean; message: string }>(`${this.apiUrl}/${id}`, datos);
  }

  cambiarEstado(id: number, activo: boolean): Observable<{ success: boolean; message: string }> {
    return this.http.patch<{ success: boolean; message: string }>(`${this.apiUrl}/${id}/estado`, { activo });
  }

  listarTrabajadores(): Observable<{ success: boolean; data: any[] }> {
    return this.http.get<{ success: boolean; data: any[] }>(this.personalUrl);
  }
}
