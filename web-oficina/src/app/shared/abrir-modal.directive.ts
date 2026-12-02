import { AfterViewInit, Directive, ElementRef, inject, OnDestroy } from '@angular/core';

@Directive({ selector: 'dialog[appAbrirModal]' })
export class AbrirModal implements AfterViewInit, OnDestroy {
  private readonly modal = inject<ElementRef<HTMLDialogElement>>(ElementRef).nativeElement;

  ngAfterViewInit(): void {
    if (typeof this.modal.showModal === 'function') this.modal.showModal();
    else this.modal.open = true;
  }

  ngOnDestroy(): void {
    if (!this.modal.open) return;
    if (typeof this.modal.close === 'function') this.modal.close();
    else this.modal.open = false;
  }
}
