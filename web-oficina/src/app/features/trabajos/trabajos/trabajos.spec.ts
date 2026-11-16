import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { of } from 'rxjs';
import { TrabajosComponent } from './trabajos';
import { TrabajoService } from '../../../core/services/trabajo';
import { AuthService } from '../../../core/services/auth';

describe('TrabajosComponent (Costura 3 - Asignación y Despacho)', () => {
  let component: TrabajosComponent;
  let fixture: ComponentFixture<TrabajosComponent>;
  let trabajoServiceSpy: any;
  let authServiceSpy: any;

  const mockCuadrillas = [
    {
      id: 10,
      nombre: 'Cuadrilla Norte Alfa',
      activa: 1,
      lider_id: 2,
      lider_nombre: 'Carlos Gómez',
      total_trabajos: 2,
      pendientes: 1,
      en_ruta: 1
    },
    {
      id: 20,
      nombre: 'Cuadrilla Sur Beta',
      activa: 1,
      lider_id: 3,
      lider_nombre: 'Pedro Morales',
      total_trabajos: 0,
      pendientes: 0,
      en_ruta: 0
    }
  ];

  const mockTrabajos = [
    {
      id: 101,
      tipo: 'CORTE',
      aviso: '100001',
      cuenta_contrato: 'CC-01',
      direccion: 'Av. Libertador 123',
      comuna: 'Santiago',
      estado_normalizado: 'PENDIENTE',
      cuadrilla_id: null,
      cuadrilla_nombre: null,
      cuadrilla_lider_id: null,
      cuadrilla_lider_nombre: null
    },
    {
      id: 102,
      tipo: 'REPOSICION',
      aviso: '100002',
      cuenta_contrato: 'CC-02',
      direccion: 'Calle Luna 456',
      comuna: 'Santiago',
      estado_normalizado: 'PENDIENTE',
      cuadrilla_id: 10,
      cuadrilla_nombre: 'Cuadrilla Norte Alfa',
      cuadrilla_lider_id: 2,
      cuadrilla_lider_nombre: 'Carlos Gómez'
    },
    {
      id: 103,
      tipo: 'CORTE',
      aviso: '100003',
      cuenta_contrato: 'CC-03',
      direccion: 'Pasadizo Sol 789',
      comuna: 'Providencia',
      estado_normalizado: 'PENDIENTE',
      cuadrilla_id: null,
      cuadrilla_nombre: null,
      cuadrilla_lider_id: null,
      cuadrilla_lider_nombre: null
    }
  ];

  beforeEach(async () => {
    trabajoServiceSpy = {
      obtenerTrabajos: () => of({
        success: true,
        data: [...mockTrabajos.map(t => ({ ...t }))],
        total: 3,
        conteos: { PENDIENTES: 3, CORTE: 2, REPOSICION: 1 }
      }),
      obtenerCargaCuadrillas: () => of({
        success: true,
        data: [...mockCuadrillas.map(c => ({ ...c }))]
      }),
      asignarCuadrilla: (id: number, cId: number | null) => of({
        success: true,
        data: {
          id,
          cuadrilla_id: cId,
          cuadrilla_nombre: cId === 10 ? 'Cuadrilla Norte Alfa' : null,
          cuadrilla_lider_id: cId === 10 ? 2 : null,
          cuadrilla_lider_nombre: cId === 10 ? 'Carlos Gómez' : null
        }
      }),
      asignarCuadrillaMasivo: () => of({
        success: true,
        message: 'Trabajos asignados correctamente'
      })
    };

    authServiceSpy = {
      usuarioActual$: of({ id: 1, nombre_usuario: 'admin', rol: 'ADMIN' }),
      logout: () => {}
    };

    await TestBed.configureTestingModule({
      imports: [TrabajosComponent],
      providers: [
        provideRouter([]),
        { provide: TrabajoService, useValue: trabajoServiceSpy },
        { provide: AuthService, useValue: authServiceSpy }
      ]
    }).compileComponents();

    fixture = TestBed.createComponent(TrabajosComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
  });

  it('debe inicializar cargando trabajos y cuadrillas con métricas de carga', () => {
    expect(component).toBeTruthy();
    expect(component.cargando).toBe(false);
    expect(fixture.nativeElement.querySelector('.apple-loading-overlay')).toBeNull();
    expect(component.trabajos.length).toBe(3);
    expect(component.cuadrillasConCarga.length).toBe(2);
    expect(component.totalTrabajos).toBe(3);
  });

  describe('Gestión de Selección Múltiple (Dock Flotante)', () => {
    it('debe agregar y remover IDs con toggleSeleccion', () => {
      expect(component.hayAlgunoSeleccionado()).toBe(false);

      component.toggleSeleccion(101);
      expect(component.seleccionadosIds.has(101)).toBe(true);
      expect(component.hayAlgunoSeleccionado()).toBe(true);

      component.toggleSeleccion(101);
      expect(component.seleccionadosIds.has(101)).toBe(false);
      expect(component.hayAlgunoSeleccionado()).toBe(false);
    });

    it('debe seleccionar todos y deseleccionar todos con toggleSeleccionarTodos', () => {
      expect(component.estanTodosSeleccionados()).toBe(false);

      // Primer toggle: selecciona todos
      component.toggleSeleccionarTodos();
      expect(component.estanTodosSeleccionados()).toBe(true);
      expect(component.seleccionadosIds.size).toBe(3);
      expect(component.seleccionadosIds.has(101)).toBe(true);
      expect(component.seleccionadosIds.has(102)).toBe(true);
      expect(component.seleccionadosIds.has(103)).toBe(true);

      // Segundo toggle: deselecciona todos
      component.toggleSeleccionarTodos();
      expect(component.estanTodosSeleccionados()).toBe(false);
      expect(component.seleccionadosIds.size).toBe(0);
    });

    it('debe calcular correctamente resumenSeleccion (total, cortes, reposiciones y comunas)', () => {
      component.toggleSeleccion(101); // CORTE, Santiago
      component.toggleSeleccion(102); // REPOSICION, Santiago
      component.toggleSeleccion(103); // CORTE, Providencia

      const resumen = component.resumenSeleccion;
      expect(resumen.total).toBe(3);
      expect(resumen.cortes).toBe(2);
      expect(resumen.reposiciones).toBe(1);

      const stgo = resumen.comunas.find(c => c.nombre === 'Santiago');
      const prov = resumen.comunas.find(c => c.nombre === 'Providencia');
      expect(stgo?.cantidad).toBe(2);
      expect(prov?.cantidad).toBe(1);
    });

    it('debe limpiar selección, cerrar modal y resetear mensaje con limpiarSeleccion', () => {
      component.toggleSeleccion(101);
      component.modalDespachoAbierto = true;
      component.mensajeExitoMasivo = 'Operación completada';

      component.limpiarSeleccion();

      expect(component.seleccionadosIds.size).toBe(0);
      expect(component.modalDespachoAbierto).toBe(false);
      expect(component.mensajeExitoMasivo).toBe('');
    });
  });

  describe('Modal Sheet de Despacho Masivo', () => {
    it('no debe abrir el modal si no hay elementos seleccionados', () => {
      component.limpiarSeleccion();
      component.abrirModalDespacho();
      expect(component.modalDespachoAbierto).toBe(false);
    });

    it('debe abrir el modal cuando hay elementos seleccionados y permitir cerrarlo', () => {
      component.toggleSeleccion(101);
      component.abrirModalDespacho();
      expect(component.modalDespachoAbierto).toBe(true);

      component.cerrarModalDespacho();
      expect(component.modalDespachoAbierto).toBe(false);
    });

    it('ejecutarDespachoMasivo debe invocar servicio, actualizar filas locales y resetear selección', () => {
      let llamadoConIds: number[] = [];
      let llamadoConCuadrilla: number | null = -1;

      trabajoServiceSpy.asignarCuadrillaMasivo = (ids: number[], cId: number | null) => {
        llamadoConIds = ids;
        llamadoConCuadrilla = cId;
        return of({ success: true });
      };

      component.toggleSeleccion(101);
      component.toggleSeleccion(103);
      component.modalDespachoAbierto = true;

      component.ejecutarDespachoMasivo(10);

      expect(llamadoConIds).toEqual([101, 103]);
      expect(llamadoConCuadrilla).toBe(10);
      expect(component.modalDespachoAbierto).toBe(false);
      expect(component.seleccionadosIds.size).toBe(0);

      // Verificamos actualización local optimista
      const t101 = component.trabajos.find(t => t.id === 101);
      const t103 = component.trabajos.find(t => t.id === 103);
      expect(t101.cuadrilla_id).toBe(10);
      expect(t101.cuadrilla_nombre).toBe('Cuadrilla Norte Alfa');
      expect(t103.cuadrilla_id).toBe(10);
      expect(t103.cuadrilla_nombre).toBe('Cuadrilla Norte Alfa');

      // Toast mensaje de éxito
      expect(component.mensajeExitoMasivo).toContain('2 trabajos despachados con éxito a Cuadrilla Norte Alfa');
    });

    it('ejecutarDespachoMasivo con null debe desasignar los trabajos seleccionados', () => {
      let llamadoConCuadrilla: any = -1;
      trabajoServiceSpy.asignarCuadrillaMasivo = (_ids: number[], cId: number | null) => {
        llamadoConCuadrilla = cId;
        return of({ success: true });
      };

      component.toggleSeleccion(102); // 102 inicialmente asignado a cuadrilla 10
      component.ejecutarDespachoMasivo(null);

      expect(llamadoConCuadrilla).toBeNull();
      const t102 = component.trabajos.find(t => t.id === 102);
      expect(t102.cuadrilla_id).toBeNull();
      expect(t102.cuadrilla_nombre).toBe('Sin asignar');
    });
  });

  describe('Inspector Lateral y Asignación Individual', () => {
    it('seleccionarTrabajo debe alternar selección y cargar cuadrilla actual en el selector', () => {
      const trabajo2 = component.trabajos.find(t => t.id === 102);
      component.seleccionarTrabajo(trabajo2);

      expect(component.trabajoSeleccionado).toBe(trabajo2);
      expect(component.cuadrillaSeleccionadaIndividual).toBe(10);

      // Si se selecciona el mismo trabajo, se cierra el detalle
      component.seleccionarTrabajo(trabajo2);
      expect(component.trabajoSeleccionado).toBeNull();
      expect(component.cuadrillaSeleccionadaIndividual).toBeNull();
    });

    it('guardarAsignacionIndividual debe invocar servicio, actualizar el trabajo localmente y mostrar toast', () => {
      const trabajo1 = component.trabajos.find(t => t.id === 101);
      component.seleccionarTrabajo(trabajo1);
      component.cuadrillaSeleccionadaIndividual = 10;

      component.guardarAsignacionIndividual();

      expect(component.trabajoSeleccionado.cuadrilla_id).toBe(10);
      expect(component.trabajoSeleccionado.cuadrilla_nombre).toBe('Cuadrilla Norte Alfa');
      expect(component.trabajoSeleccionado.cuadrilla_lider_nombre).toBe('Carlos Gómez');

      const itemEnLista = component.trabajos.find(t => t.id === 101);
      expect(itemEnLista.cuadrilla_id).toBe(10);
      expect(component.mensajeExitoIndividual).toContain('Asignado a Cuadrilla Norte Alfa');
    });

    it('guardarAsignacionIndividual con null debe reflejar desasignación', () => {
      trabajoServiceSpy.asignarCuadrilla = (id: number, cId: number | null) => of({
        success: true,
        data: {
          id,
          cuadrilla_id: null,
          cuadrilla_nombre: null,
          cuadrilla_lider_id: null,
          cuadrilla_lider_nombre: null
        }
      });

      const trabajo2 = component.trabajos.find(t => t.id === 102);
      component.seleccionarTrabajo(trabajo2);
      component.cuadrillaSeleccionadaIndividual = null;

      component.guardarAsignacionIndividual();

      expect(component.trabajoSeleccionado.cuadrilla_id).toBeNull();
      expect(component.mensajeExitoIndividual).toBe('Trabajo desasignado correctamente');
    });
  });
});
