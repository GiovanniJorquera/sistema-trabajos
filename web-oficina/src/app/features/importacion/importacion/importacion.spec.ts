import { ComponentFixture, TestBed } from '@angular/core/testing';
import { Router } from '@angular/router';
import { Observable, of, throwError } from 'rxjs';
import { AuthService } from '../../../core/services/auth';
import { ImportacionService } from '../../../core/services/importacion';
import { ImportacionComponent } from './importacion';

describe('ImportacionComponent', () => {
  let component: ImportacionComponent;
  let fixture: ComponentFixture<ImportacionComponent>;
  let respuestaImportacion: Observable<any>;

  beforeEach(async () => {
    respuestaImportacion = of({
      success: true,
      resumen: {
        registros_validos: 2,
        registros_error: 1
      }
    });

    await TestBed.configureTestingModule({
      imports: [ImportacionComponent],
      providers: [
        {
          provide: ImportacionService,
          useValue: { subirExcel: () => respuestaImportacion }
        },
        { provide: AuthService, useValue: { logout: () => undefined } },
        { provide: Router, useValue: { navigate: () => Promise.resolve(true) } }
      ]
    }).compileComponents();

    fixture = TestBed.createComponent(ImportacionComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
  });

  it('shows a visible partial-success notification with database counts', () => {
    component.archivoSeleccionado = new File(['data'], 'trabajos.xlsx');

    component.subirArchivo();
    fixture.detectChanges();

    const notification = fixture.nativeElement.querySelector('[role="status"]');
    expect(notification.textContent).toContain('2 registros válidos');
    expect(notification.textContent).toContain('1 fila con error');
    expect(notification.classList).toContain('alert-warning');
    expect(component.cargando).toBe(false);
  });

  it('shows the backend incompatibility message after a failed upload', () => {
    respuestaImportacion = throwError(() => ({
      status: 400,
      error: { message: 'El archivo no es compatible con CORTE.' }
    }));
    component.archivoSeleccionado = new File(['data'], 'lecturas.xlsx');

    component.subirArchivo();
    fixture.detectChanges();

    const notification = fixture.nativeElement.querySelector('[role="alert"]');
    expect(notification.textContent).toContain('El archivo no es compatible con CORTE.');
    expect(component.cargando).toBe(false);
  });
});
