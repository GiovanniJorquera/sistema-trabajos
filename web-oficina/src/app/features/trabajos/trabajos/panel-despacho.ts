import { NgTemplateOutlet } from '@angular/common';
import { TrabajoOficina, permiteDespacho } from './trabajos-tabla';
import { finalize } from 'rxjs';
import { AfterViewInit, Component, ElementRef, OnInit, inject, input, output, viewChild, ChangeDetectorRef } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { CuadrillaCarga, TrabajoService } from '../../../core/services/trabajo';

@Component({
  selector: 'app-panel-despacho',
  imports: [FormsModule, NgTemplateOutlet],
  templateUrl: './panel-despacho.html',
  styleUrl: './panel-despacho.scss'
})
export class PanelDespacho implements OnInit, AfterViewInit {
  private readonly cambio = inject(ChangeDetectorRef);
  readonly trabajo = input<TrabajoOficina>();
  readonly ids = input<number[]>([]);
  readonly referencias = input<CuadrillaCarga[] | null>(null);
  readonly editable = input(false);
  readonly cerrar = output<void>();
  readonly guardado = output<number>();
  readonly cerrarInspector = viewChild<ElementRef<HTMLButtonElement>>('cerrarInspector');
  readonly panel = viewChild<ElementRef<HTMLDialogElement>>('panel');
  private readonly servicio = inject(TrabajoService);
  cuadrillas: CuadrillaCarga[] = [];
  destino: number | null = null;
  cargando = false;
  enviando = false;
  disponible = false;
  error = '';

  lider(id: number | null | undefined): string | null | undefined {
    return this.referencias()?.find(cuadrilla => cuadrilla.id === id)?.lider_nombre;
  }

  get puedeAsignar() {
    const item = this.trabajo();
    return this.editable() && (!item || permiteDespacho(item));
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

  ngAfterViewInit() {
    this.panel()?.nativeElement.showModal();
    this.cerrarInspector()?.nativeElement.focus();
  }

  cancelar(event: Event) {
    event.preventDefault();
    if (!this.enviando) this.cerrar.emit();
  }

  guardar() {
    if (!this.disponible || this.enviando) return;
    this.enviando = true;
    this.error = '';
    const trabajo = this.trabajo();
    const ids = trabajo ? [trabajo.id] : this.ids();
    this.servicio.asignarCuadrilla(ids, this.destino).pipe(finalize(() => this.cambio.markForCheck())).subscribe({
      next: respuesta => this.guardado.emit(respuesta.data.total_actualizados),
      error: err => { this.error = err.error?.message || 'No se pudo guardar la asignación.'; this.enviando = false; }
    });
  }
}
