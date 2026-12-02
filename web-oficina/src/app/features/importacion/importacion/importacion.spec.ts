import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { Observable, Subject, of, throwError } from 'rxjs';
import { AuthService } from '../../../core/services/auth';
import { ImportacionService } from '../../../core/services/importacion';
import { ImportacionComponent } from './importacion';

describe('ImportacionComponent', () => {
  let component: ImportacionComponent;
  let fixture: ComponentFixture<ImportacionComponent>;
  let respuestaImportacion: Observable<any>;
  let llamadas: number;
  let validaciones: number;

  beforeEach(async () => {
    llamadas = 0;
    validaciones = 0;
    respuestaImportacion = of({
      success: true,
      resumen: {
        registros_validos: 2,
        registros_error: 1,
        completados: 3
      }
    });

    await TestBed.configureTestingModule({
      imports: [ImportacionComponent],
      providers: [
        provideRouter([]),
        {
          provide: ImportacionService,
          useValue: {
            comprobarConexion: () => of({ success: true }),
            subirExcel: () => { llamadas++; return respuestaImportacion; },
            validarExcel: () => { validaciones++; return respuestaImportacion; }
          }
        },
        { provide: AuthService, useValue: { usuarioActual$: of({ rol: 'ADMIN', nombre_usuario: 'Pruebas' }), logout: () => undefined } }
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
    expect(component.metricas.map(m => m.etiqueta)).not.toContain('Completados');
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
  it('previene envíos repetidos mientras se procesa el archivo', () => {
    respuestaImportacion = new Subject();
    component.elegirArchivos([new File(['data'], 'trabajos.xlsx')]);
    component.subirArchivo();
    component.subirArchivo();
    component.retirarArchivo();
    expect(llamadas).toBe(1);
    expect(component.archivoSeleccionado?.name).toBe('trabajos.xlsx');
  });

  it('valida sin guardar y conserva el archivo para importar después', () => {
    component.elegirArchivos([new File(['data'], 'trabajos.xlsx')]);
    component.subirArchivo(true);
    expect(validaciones).toBe(1);
    expect(llamadas).toBe(0);
    expect(component.archivoSeleccionado?.name).toBe('trabajos.xlsx');
    expect(component.mensajeExito).toContain('No se guardaron cambios');
    expect(component.metricas.map(m => m.etiqueta)).not.toContain('Nuevos');
  });

  it('rechaza una selección vacía y permite reemplazarla', () => {
    component.elegirArchivos([new File([], 'vacia.xlsx')]);
    expect(component.archivoSeleccionado).toBeNull();
    expect(component.mensajeError).toContain('100 MiB');
    component.elegirArchivos([new File(['datos'], 'valida.xls')]);
    expect(component.archivoSeleccionado?.name).toBe('valida.xls');
  });
});
