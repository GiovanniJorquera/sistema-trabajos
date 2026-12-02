import { AsyncPipe } from '@angular/common';
import { HttpClient } from '@angular/common/http';
import { Component, inject, OnInit, ChangeDetectorRef } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Router } from '@angular/router';
import { forkJoin, Observable, finalize } from 'rxjs';
import { AuthService } from '../../core/services/auth';
import { OficinaLayout } from '../../shared/oficina-layout';
import { environment } from '../../../environments/environment';

interface Cuadrilla { id: number; nombre: string; activa: boolean; lider_id: number | null; lider_nombre: string | null }
interface Trabajador { id: number; nombre: string; activo: boolean; cuadrilla_id: number | null; cuadrilla: string | null }

@Component({
  selector: 'app-cuadrillas',
  imports: [AsyncPipe, FormsModule, OficinaLayout],
  styleUrl: '../../shared/oficina-admin.scss',
  template: `
    <app-oficina-layout [usuario]="(usuario$ | async)?.nombre_usuario" [rol]="(usuario$ | async)?.rol" (salir)="cerrarSesion()">
      <main class="app-main">
        <header class="page-header">
          <div><span class="eyebrow">ADMINISTRACIÓN</span><h1 class="page-title">Cuadrillas y personal</h1></div>
        </header>
        @if (error) { <p class="alert alert-danger" role="alert">{{ error }}</p> }
        @if (mensaje) { <p class="alert alert-success" role="status">{{ mensaje }}</p> }
        @if (cargando) { <p role="status">Cargando cuadrillas y personal…</p> }
        @if (disponible) {
          <form class="toolbar-card" (ngSubmit)="crearCuadrilla()">
            <label for="nombreCuadrilla">Nueva cuadrilla</label>
            <input id="nombreCuadrilla" name="nombre" [(ngModel)]="nombreCuadrilla" required maxlength="100">
            <button type="submit" class="btn btn-primary" [disabled]="guardando || !nombreCuadrilla.trim()">Crear</button>
          </form>
          <div class="crew-grid">
            @for (equipo of cuadrillas; track equipo.id) {
              <section class="crew-card">
                <h2 class="h5">{{ equipo.nombre }}</h2>
                <p><span class="badge">{{ equipo.activa ? 'Activa' : 'Inactiva' }}</span> · {{ miembros(equipo.id).length }} miembros activos</p>
                <details>
                  <summary>Gestionar cuadrilla</summary>
                  <form class="mt-2" (ngSubmit)="guardarCuadrilla(equipo)">
                    <label [for]="'nombre-' + equipo.id">Nombre</label>
                    <input class="form-control mb-2" [id]="'nombre-' + equipo.id" name="nombre" [(ngModel)]="equipo.nombre" required maxlength="100">
                    <label [for]="'lider-' + equipo.id">Líder</label>
                    <select class="form-select mb-2" [id]="'lider-' + equipo.id" name="lider" [(ngModel)]="equipo.lider_id">
                      <option [ngValue]="null">Sin líder</option>
                      @for (miembro of miembros(equipo.id); track miembro.id) {
                        <option [ngValue]="miembro.id">{{ miembro.nombre }}</option>
                      }
                    </select>
                    <label class="d-block mb-2"><input type="checkbox" name="activa" [(ngModel)]="equipo.activa"> Activa</label>
                    <button type="submit" class="btn btn-primary" [disabled]="guardando">Guardar cuadrilla</button>
                  </form>
                </details>
                <p class="mt-2 mb-0">Líder registrado: {{ equipo.lider_nombre || 'Sin líder' }}</p>
              </section>
            } @empty { <p>No hay cuadrillas registradas.</p> }
          </div>
          <section class="table-card">
            <h2 class="h5">Personal</h2>
            <form class="toolbar-card" (ngSubmit)="crearTrabajador()">
              <label for="nombreTrabajador">Nuevo Trabajador</label>
              <input id="nombreTrabajador" name="nombre" required maxlength="100" [(ngModel)]="nombreTrabajador">
              <label for="codigoTrabajador">RUT</label>
              <input id="codigoTrabajador" name="codigo" maxlength="20" [(ngModel)]="codigoTrabajador">
              <button type="submit" class="btn btn-primary" [disabled]="guardando || !nombreTrabajador.trim()">Crear</button>
            </form>
            <div class="table-responsive" role="region" aria-label="Trabajadores" tabindex="0">
              <table class="users-table">
                <thead><tr><th scope="col">Trabajador</th><th scope="col">Cuadrilla</th><th scope="col">Traslado</th></tr></thead>
                <tbody>
                  @for (trabajador of trabajadores; track trabajador.id) {
                    <tr>
                      <td>{{ trabajador.nombre }} @if (!trabajador.activo) { <span class="badge">Inactivo</span> }</td>
                      <td>{{ trabajador.cuadrilla || 'Sin cuadrilla' }}</td>
                      <td>
                        <form (ngSubmit)="moverTrabajador(trabajador.id)" class="d-flex flex-wrap gap-2">
                          <select [attr.aria-label]="'Destino para ' + trabajador.nombre" name="destino" [(ngModel)]="destinos[trabajador.id]" [disabled]="!trabajador.activo || guardando">
                            <option [ngValue]="null">Sin cuadrilla</option>
                            @for (equipo of activas; track equipo.id) {
                              <option [ngValue]="equipo.id">{{ equipo.nombre }}</option>
                            }
                          </select>
                          <button type="submit" class="btn btn-sm btn-outline-primary" [disabled]="!trabajador.activo || guardando || destinos[trabajador.id] === trabajador.cuadrilla_id">Guardar</button>
                        </form>
                      </td>
                    </tr>
                  } @empty { <tr><td colspan="3">No hay Trabajadores registrados.</td></tr> }
                </tbody>
              </table>
            </div>
          </section>
        }
      </main>
    </app-oficina-layout>
  `
})
export class CuadrillasComponent implements OnInit {
  private readonly cambio = inject(ChangeDetectorRef);
  private readonly http = inject(HttpClient);
  private readonly auth = inject(AuthService);
  private readonly router = inject(Router);
  private readonly api = environment.apiUrl;
  readonly usuario$ = this.auth.usuarioActual$;

  cuadrillas: Cuadrilla[] = [];
  trabajadores: Trabajador[] = [];
  destinos: Record<number, number | null> = {};
  nombreCuadrilla = '';
  nombreTrabajador = '';
  codigoTrabajador = '';
  cargando = false;
  guardando = false;
  disponible = false;
  error = '';
  mensaje = '';

  ngOnInit() { this.cargar(); }
  get activas() { return this.cuadrillas.filter(cuadrilla => cuadrilla.activa); }
  miembros(id: number) { return this.trabajadores.filter(t => t.activo && t.cuadrilla_id === id); }

  cargar() {
    this.cargando = true;
    forkJoin({
      cuadrillas: this.http.get<{ data: Cuadrilla[] }>(`${this.api}/administracion/cuadrillas`),
      trabajadores: this.http.get<{ data: Trabajador[] }>(`${this.api}/trabajadores`)
    }).pipe(finalize(() => this.cambio.markForCheck())).subscribe({
      next: ({ cuadrillas, trabajadores }) => {
        this.cuadrillas = cuadrillas.data.map(c => ({ ...c, activa: Boolean(c.activa) }));
        this.trabajadores = trabajadores.data;
        this.destinos = Object.fromEntries(this.trabajadores.map(t => [t.id, t.cuadrilla_id]));
        this.disponible = true;
        this.cargando = false;
      },
      error: () => {
        this.error = 'No se pudo cargar la administración de cuadrillas. Comprueba que el esquema de líderes esté disponible.';
        this.disponible = false;
        this.cargando = false;
      }
    });
  }

  crearCuadrilla() {
    this.guardar(this.http.post(`${this.api}/cuadrillas`, { nombre: this.nombreCuadrilla }), () => this.nombreCuadrilla = '');
  }

  crearTrabajador() {
    this.guardar(this.http.post(`${this.api}/trabajadores`, { nombre: this.nombreTrabajador, codigo: this.codigoTrabajador }), () => {
      this.nombreTrabajador = '';
      this.codigoTrabajador = '';
    });
  }

  guardarCuadrilla({ id, nombre, activa, lider_id }: Cuadrilla) {
    this.guardar(this.http.put(`${this.api}/administracion/cuadrillas/${id}`, { nombre, activa, lider_id }));
  }

  moverTrabajador(id: number) {
    this.guardar(this.http.put(`${this.api}/administracion/trabajadores/${id}/cuadrilla`, { cuadrilla_id: this.destinos[id] }));
  }

  private guardar(peticion: Observable<unknown>, despues?: () => void) {
    if (this.guardando || this.cargando) return;
    this.guardando = true;
    this.error = '';
    this.mensaje = '';
    peticion.pipe(finalize(() => this.cambio.markForCheck())).subscribe({
      next: () => {
        this.guardando = false;
        this.mensaje = 'Cambios guardados.';
        despues?.();
        this.cargar();
      },
      error: err => {
        this.guardando = false;
        this.error = err.error?.message || 'No se pudo guardar el cambio.';
      }
    });
  }

  cerrarSesion() {
    this.auth.logout();
    this.router.navigate(['/login']);
  }
}
