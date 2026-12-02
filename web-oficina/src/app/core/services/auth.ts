import { Injectable } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { BehaviorSubject, Observable, tap } from 'rxjs';
import { environment } from '../../../environments/environment';
import { jwtDecode } from 'jwt-decode';

@Injectable({
  providedIn: 'root'
})
export class AuthService {
  private apiUrl = `${environment.apiUrl}/auth`;
  
  private usuarioActualSubject = new BehaviorSubject<any>(null);
  public usuarioActual$ = this.usuarioActualSubject.asObservable();

  constructor(private http: HttpClient) { 
    this.cargarUsuarioDesdeToken();
  }

  login(credenciales: any): Observable<any> {
    return this.http.post(`${this.apiUrl}/login`, credenciales).pipe(
      tap((respuesta: any) => {
        if (respuesta.success && respuesta.token) {
          this.guardarToken(respuesta.token, respuesta.usuario?.nombre_usuario);
        }
      })
    );
  }

  logout(): void {
    localStorage.removeItem('token');
    localStorage.removeItem('nombre_usuario');
    this.usuarioActualSubject.next(null);
  }

  obtenerToken(): string | null {
    return localStorage.getItem('token');
  }

  estaAutenticado(): boolean {
    return this.obtenerToken() !== null && this.usuarioActualSubject.value !== null;
  }

  private guardarToken(token: string, nombreUsuario: unknown): void {
    localStorage.setItem('token', token);
    if (typeof nombreUsuario === 'string' && nombreUsuario.trim()) {
      localStorage.setItem('nombre_usuario', nombreUsuario);
    } else {
      localStorage.removeItem('nombre_usuario');
    }
    this.cargarUsuarioDesdeToken();
  }

  private cargarUsuarioDesdeToken(): void {
    const token = this.obtenerToken();
    if (token) {
      try {
        const payload = jwtDecode<{ nombre_usuario?: string }>(token);
        const nombre = payload.nombre_usuario || localStorage.getItem('nombre_usuario');
        this.usuarioActualSubject.next({ ...payload, nombre_usuario: nombre });
      } catch (error) {
        this.logout();
      }
    }
  }
}
