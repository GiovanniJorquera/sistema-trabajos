import { Component, input, output } from '@angular/core';
import { RouterLink, RouterLinkActive } from '@angular/router';

@Component({
  selector: 'app-oficina-layout',
  imports: [RouterLink, RouterLinkActive],
  template: `
    <header class="titlebar">
      <a routerLink="/trabajos" class="brand">Sistema de Trabajos</a>
      <span>{{ usuario() || 'Usuario' }} <small>{{ rol() }}</small></span>
      <button type="button" (click)="salir.emit()">Cerrar sesión</button>
    </header>
    <div class="layout">
      <nav aria-label="Navegación principal">
        <a routerLink="/trabajos" routerLinkActive="selected" ariaCurrentWhenActive="page">Trabajos</a>
        @if (rol() === 'ADMIN') {
          <a routerLink="/importar">Importar Excel</a>
          <a routerLink="/usuarios" routerLinkActive="selected" ariaCurrentWhenActive="page">Usuarios</a>
          <a routerLink="/cuadrillas" routerLinkActive="selected" ariaCurrentWhenActive="page">Cuadrillas</a>
        }
      </nav>
      <div class="content"><ng-content /></div>
    </div>
  `,
  styles: `
    :host { display: block; min-height: 100vh; color: var(--apple-text-primary); background: var(--apple-canvas-bg); font-family: var(--apple-font); }
    .titlebar { display: flex; gap: 12px; flex-wrap: wrap; align-items: center; padding: 8px 16px; min-height: 48px; background: var(--apple-surface-bg); border-bottom: 1px solid var(--apple-border); }
    .brand { margin-right: auto; color: inherit; text-decoration: none; font-weight: 700; }
    small { background: var(--apple-gray-subtle); padding: 4px 8px; border-radius: var(--apple-pill-radius); }
    button, nav a { color: inherit; border: 1px solid transparent; border-radius: 8px; padding: 7px 10px; background: transparent; }
    button { border-color: var(--apple-gray); }
    button:hover, nav a:hover { background: var(--apple-blue-subtle); }
    :is(a, button):focus-visible { outline: 2px solid var(--apple-blue-hover); outline-offset: 2px; }
    .layout { display: grid; grid-template-columns: 240px minmax(0, 1fr); min-height: calc(100vh - 48px); }
    nav { display: flex; flex-direction: column; gap: 4px; padding: 14px 10px; background: rgba(246, 246, 248, .88); border-right: 1px solid var(--apple-border); }
    nav a { text-decoration: none; font-weight: 600; }
    nav a.selected { color: var(--apple-blue-hover); background: #fff; border-color: var(--apple-border); box-shadow: var(--apple-shadow-sm); }
    .content { min-width: 0; }
    @media (max-width: 860px) {
      .layout { grid-template-columns: minmax(0, 1fr); }
      nav { flex-direction: row; flex-wrap: wrap; border-right: 0; border-bottom: 1px solid var(--apple-border); }
    }
  `
})
export class OficinaLayout {
  readonly usuario = input<string>();
  readonly rol = input<string>();
  readonly salir = output<void>();
}
