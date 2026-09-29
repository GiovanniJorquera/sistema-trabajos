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
          this.guardarToken(respuesta.token);
        }
      })
    );
  }

  logout(): void {
    localStorage.removeItem('token');
    this.usuarioActualSubject.next(null);
  }

  obtenerToken(): string | null {
    return localStorage.getItem('token');
  }

  estaAutenticado(): boolean {
    return this.obtenerToken() !== null && this.usuarioActualSubject.value !== null;
  }

  private guardarToken(token: string): void {
    localStorage.setItem('token', token);
    this.cargarUsuarioDesdeToken();
  }

  private cargarUsuarioDesdeToken(): void {
    const token = this.obtenerToken();
    if (token) {
      try {
        const payload = jwtDecode(token);
        this.usuarioActualSubject.next(payload);
      } catch (error) {
        this.logout();
      }
    }
  }
}