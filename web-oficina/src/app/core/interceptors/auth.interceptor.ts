import { HttpErrorResponse, HttpInterceptorFn } from '@angular/common/http';
import { inject } from '@angular/core';
import { Router } from '@angular/router';
import { tap } from 'rxjs';
import { environment } from '../../../environments/environment';
import { AuthService } from '../services/auth';

export const authInterceptor: HttpInterceptorFn = (req, next) => {
  const api = environment.apiUrl;
  const token = localStorage.getItem('token');
  if (!token || !req.url.startsWith(api + '/') || req.url === api + '/auth/login') return next(req);

  const auth = inject(AuthService);
  const router = inject(Router);
  const autenticada = req.clone({ setHeaders: { Authorization: 'Bearer ' + token } });
  return next(autenticada).pipe(tap({
    error: error => {
      if (error instanceof HttpErrorResponse && error.status === 401 && auth.obtenerToken() === token) {
        auth.logout();
        void router.navigate(['/login']);
      }
    }
  }));
};
