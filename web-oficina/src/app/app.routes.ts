import { Routes } from '@angular/router';
import { adminGuard } from './core/guards/admin.guard';
import { authGuard } from './core/guards/auth.guard';

export const routes: Routes = [
  { path: '', redirectTo: 'login', pathMatch: 'full' },
  { 
    path: 'login', 
    loadComponent: () => import('./features/auth/login/login').then(m => m.LoginComponent) 
  },
  {
    path: 'trabajos',
    loadComponent: () => import('./features/trabajos/trabajos/trabajos').then(m => m.TrabajosComponent),
    canActivate: [authGuard]
  },
  {
    path: 'importar',
    loadComponent: () => import('./features/importacion/importacion/importacion').then(m => m.ImportacionComponent),
    canActivate: [adminGuard]
  },
  {
    path: 'usuarios',
    loadComponent: () => import('./features/usuarios/usuarios').then(m => m.UsuariosComponent),
    canActivate: [adminGuard]
  },
  {
    path: 'cuadrillas',
    loadComponent: () => import('./features/cuadrillas/cuadrillas').then(m => m.CuadrillasComponent),
    canActivate: [adminGuard]
  },
  {
    path: '**',
    redirectTo: 'login'
  }
];
