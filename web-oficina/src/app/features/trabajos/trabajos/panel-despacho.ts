import { finalize } from 'rxjs';
import { AfterViewInit, Component, ElementRef, OnInit, inject, input, output, viewChild, ChangeDetectorRef } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { CuadrillaCarga, TrabajoService } from '../../../core/services/trabajo';

@Component({
  selector: 'app-panel-despacho',
  imports: [FormsModule],
  template: `
    <dialog #panel (cancel)="cancelar($event)" aria-labelledby="despacho-titulo">
      <header>
        <h2 id="despacho-titulo">{{ trabajo() ? 'Trabajo #' + trabajo().id : 'Despacho de ' + ids().length + ' trabajos' }}</h2>
        <button type="button" class="btn btn-light" [disabled]="enviando" (click)="cerrar.emit()">Cerrar</button>
      </header>
      @if (trabajo(); as item) {
        <dl>
          <dt>Aviso</dt><dd>{{ item.aviso || '—' }}</dd>
          <dt>Tipo y resultado</dt><dd>{{ item.tipo }} · {{ item.resultado }}</dd>
          <dt>Cuenta Contrato y dirección</dt><dd>{{ item.cuenta_contrato || '—' }} · {{ item.direccion || '—' }}</dd>
          <dt>Localidad y Medidor</dt><dd>{{ item.localidad || '—' }} · {{ item.medidor || '—' }}</dd>
          <dt>Cuadrilla y Trabajador</dt><dd>{{ item.cuadrilla_nombre || '—' }} · {{ item.trabajador_nombre || '—' }}</dd>
          <dt>Acción</dt><dd>{{ item.accion || item.estado_plataforma || '—' }}</dd>
        </dl>
      }
      @if (puedeAsignar) {
        @if (cargando) { <p role="status">Cargando cuadrillas…</p> }
        <form (ngSubmit)="guardar()">
          <label for="destino">Cuadrilla de destino</label>
          <select id="destino" class="form-select mb-3" [(ngModel)]="destino" name="destino" [disabled]="cargando || enviando || !disponible">
            <option [ngValue]="null">Sin asignar</option>
            @for (cuadrilla of cuadrillas; track cuadrilla.id) {
              <option [ngValue]="cuadrilla.id">{{ cuadrilla.nombre }} · {{ cuadrilla.trabajos_pendientes }} pendientes</option>
            }
          </select>
          <button type="submit" class="btn btn-primary" [disabled]="cargando || enviando || !disponible">Guardar asignación</button>
        </form>
      }
      @if (error) { <p role="alert" class="mt-3">{{ error }}</p> }
    </dialog>
  `,
  styles: `
    dialog { width: min(560px, calc(100% - 24px)); max-height: 90dvh; color: var(--apple-text-primary); border: 1px solid var(--apple-border); border-radius: 22px; box-shadow: var(--apple-shadow-lg); padding: 20px; }
    dialog::backdrop { background: rgba(0,0,0,.38); }
    header { display: flex; justify-content: space-between; gap: 12px; align-items: start; margin-bottom: 12px; }
    h2 { font-size: 1.25rem; }
    dl { background: var(--apple-canvas-bg); border-radius: var(--apple-card-radius); padding: 12px; overflow-wrap: anywhere; }
    dt { color: var(--apple-text-secondary); }
    label { margin-bottom: 4px; }
  `
})
export class PanelDespacho implements OnInit, AfterViewInit {
  private readonly cambio = inject(ChangeDetectorRef);
  readonly trabajo = input<any>();
  readonly ids = input<number[]>([]);
  readonly editable = input(false);
  readonly cerrar = output<void>();
  readonly guardado = output<number>();
  readonly panel = viewChild.required<ElementRef<HTMLDialogElement>>('panel');
  private readonly servicio = inject(TrabajoService);
  cuadrillas: CuadrillaCarga[] = [];
  destino: number | null = null;
  cargando = false;
  enviando = false;
  disponible = false;
  error = '';

  get puedeAsignar() {
    const item = this.trabajo();
    return this.editable() && (!item || (item.trabajador_id == null && ['PENDIENTE', 'POR_REVISAR'].includes(item.resultado)));
  }

  ngOnInit() {
    if (!this.puedeAsignar) return;
    this.destino = this.trabajo()?.cuadrilla_id ?? null;
    this.cargando = true;
    this.servicio.obtenerCargaCuadrillas().pipe(finalize(() => this.cambio.markForCheck())).subscribe({
      next: ({ data }) => { this.cuadrillas = data; this.disponible = true; this.cargando = false; },
      error: () => { this.error = 'No se pudieron consultar las cuadrillas.'; this.cargando = false; }
    });
  }

  ngAfterViewInit() { this.panel().nativeElement.showModal(); }

  cancelar(event: Event) {
    event.preventDefault();
    if (!this.enviando) this.cerrar.emit();
  }

  guardar() {
    if (!this.disponible || this.enviando) return;
    this.enviando = true;
    this.error = '';
    const ids = this.trabajo() ? [this.trabajo().id] : this.ids();
    this.servicio.asignarCuadrilla(ids, this.destino).pipe(finalize(() => this.cambio.markForCheck())).subscribe({
      next: respuesta => this.guardado.emit(respuesta.data.total_actualizados),
      error: err => { this.error = err.error?.message || 'No se pudo guardar la asignación.'; this.enviando = false; }
    });
  }
}
