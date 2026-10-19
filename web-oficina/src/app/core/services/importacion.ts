import { Injectable } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { Observable } from 'rxjs';
import { environment } from '../../../environments/environment';

@Injectable({
  providedIn: 'root'
})
export class ImportacionService {
  private apiUrl = `${environment.apiUrl}/importaciones`;

  constructor(private http: HttpClient) { }

  subirExcel(archivo: File, tipo: 'CORTE' | 'REPOSICION' | 'LECTURA'): Observable<any> {
    const formData = new FormData();
    formData.append('archivo', archivo);
    formData.append('tipo', tipo);

    return this.http.post(`${this.apiUrl}/preview`, formData);
  }
}