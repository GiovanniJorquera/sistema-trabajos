import { inject } from '@angular/core';
import { CanActivateFn, Router } from '@angular/router';
import { map, take } from 'rxjs';
import { AuthService } from '../services/auth';

export const adminGuard: CanActivateFn = () => {
  const router = inject(Router);
  return inject(AuthService).usuarioActual$.pipe(
    take(1),
    map(usuario => usuario?.rol === 'ADMIN' || router.createUrlTree([usuario ? '/trabajos' : '/login']))
  );
};
