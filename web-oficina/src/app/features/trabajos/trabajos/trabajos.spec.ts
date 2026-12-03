import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { BehaviorSubject, of, Subject, throwError } from 'rxjs';
import { vi } from 'vitest';
import { TrabajosComponent } from './trabajos';
import { TrabajoService } from '../../../core/services/trabajo';
import { AlertaService, AlertaDiscrepancia } from '../../../core/services/alerta';
import { AuthService } from '../../../core/services/auth';

describe('TrabajosComponent', () => {
  let component: TrabajosComponent;
  let fixture: ComponentFixture<TrabajosComponent>;
  let usuarioActual$: BehaviorSubject<{ id: number; nombre_usuario: string; rol: string }>;

  const alertaMedidorMock: AlertaDiscrepancia = {
    id: 12,
    trabajo_id: 50,
    tipo_alerta: 'MEDIDOR_DISCREPANTE',
    estado: 'PENDIENTE',
    valor_excel: 'MED-001',
    valor_terreno: 'MED-999',
    cuenta_contrato: '100200300',
    aviso: 'AV-50',
    tipo: 'LECTURA',
    direccion: 'Av. Central 123',
    medidor: 'MED-001',
    resultado: 'COMPLETADO',
    accion: 'LECTURA EFECTIVA',
    cuadrilla_nombre: 'Cuadrilla Norte',
    trabajador_nombre: 'Juan Pérez',
    foto_url: '202611/trabajo-50.jpg',
    indice_consumo: '12345',
    indice_ocr_sugerido: '12340',
    medidor_detectado: 'MED-999',
    gps_lat: -33.45,
    gps_lng: -70.66,
    capturado_en: '2026-11-28 09:50:00'
  };

  let trabajoServiceMock: {
    obtenerTrabajos: ReturnType<typeof vi.fn>;
    obtenerCargaCuadrillas: ReturnType<typeof vi.fn>;
    obtenerLideresCuadrillas: ReturnType<typeof vi.fn>;
    exportarNovedades: ReturnType<typeof vi.fn>;
  };
  let alertaServiceMock: {
    obtenerAlertas: ReturnType<typeof vi.fn>;
    resolverAlerta: ReturnType<typeof vi.fn>;
    obtenerFotoEvidencia: ReturnType<typeof vi.fn>;
  };

  beforeEach(async () => {
    trabajoServiceMock = {
      obtenerCargaCuadrillas: vi.fn().mockReturnValue(of({ data: [] })),
      obtenerLideresCuadrillas: vi.fn().mockReturnValue(of({ data: [] })),
      obtenerTrabajos: vi.fn().mockReturnValue(
        of({
          success: true,
          total: 1,
          conteos: { PENDIENTES: 1, CORTE: 0, REPOSICION: 0, FALLIDAS: 0 },
          limit: 250,
          offset: 0,
          data: [{ id: 1, fecha: '2026-11-28', tipo: 'LECTURA', resultado: 'PENDIENTE' }]
        })
      ),
      exportarNovedades: vi.fn().mockReturnValue(of(new Blob(['xlsx'], { type: 'application/octet-stream' })))
    };

    alertaServiceMock = {
      obtenerAlertas: vi.fn().mockReturnValue(
        of({
          success: true,
          pendientes: 3,
          total: 1,
          data: [alertaMedidorMock]
        })
      ),
      resolverAlerta: vi.fn().mockReturnValue(
        of({ success: true, alerta: { id: 12, estado: 'RESUELTA' } })
      ),
      obtenerFotoEvidencia: vi.fn().mockReturnValue(
        of(new Blob(['img'], { type: 'image/jpeg' }))
      )
    };

    usuarioActual$ = new BehaviorSubject({ id: 1, nombre_usuario: 'admin', rol: 'ADMIN' });
    const authServiceMock = {
      usuarioActual$,
      logout: vi.fn()
    };

    await TestBed.configureTestingModule({
      imports: [TrabajosComponent],
      providers: [
        provideRouter([]),
        { provide: TrabajoService, useValue: trabajoServiceMock },
        { provide: AlertaService, useValue: alertaServiceMock },
        { provide: AuthService, useValue: authServiceMock }
      ]
    }).compileComponents();

    fixture = TestBed.createComponent(TrabajosComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('abre Alertas para OFICINA sin solicitar el listado ni mostrar navegación no autorizada', () => {
    fixture.destroy();
    trabajoServiceMock.obtenerTrabajos.mockClear();
    usuarioActual$.next({ id: 2, nombre_usuario: 'oficina', rol: 'OFICINA' });
    fixture = TestBed.createComponent(TrabajosComponent);
    fixture.detectChanges();
    const vista = fixture.componentInstance;
    const pantalla = fixture.nativeElement as HTMLElement;
    expect(vista.vistaActual).toBe('ALERTAS');
    expect(vista.filtrosSidebar.map(filtro => filtro.clave)).toEqual(['ALERTAS']);
    expect(pantalla.textContent).toContain('Alertas y reportes');
    expect(pantalla.querySelector('a[href="/importar"]')).toBeNull();
    vista.cambiarVista('ALL');
    expect(vista.vistaActual).toBe('ALERTAS');
    expect(trabajoServiceMock.obtenerTrabajos).not.toHaveBeenCalled();
  });

  it('muestra la pestaña Alertas pendientes con contador en tiempo real y carga alertas al seleccionarla', () => {
    const compiled = fixture.nativeElement as HTMLElement;
    const tabsText = compiled.querySelector('.tabs')?.textContent || '';

    expect(tabsText).toContain('Alertas pendientes');
    expect(component.pendientesAlertas).toBe(3);

    component.cambiarVista('ALERTAS');
    fixture.detectChanges();

    expect(alertaServiceMock.obtenerAlertas).toHaveBeenCalledWith({
      estado: 'PENDIENTE',
      tipo_alerta: undefined
    });
    expect(component.alertas.length).toBe(1);
  });

  it('abre el panel de revisión con foto autenticada, lectura OCR, GPS y resuelve la alerta', () => {
    vi.spyOn(URL, 'createObjectURL').mockReturnValue('blob:http://localhost/evidencia-1');
    vi.spyOn(URL, 'revokeObjectURL').mockImplementation(() => {});

    component.cambiarVista('ALERTAS');
    component.abrirPanelAlerta(alertaMedidorMock);
    fixture.detectChanges();

    expect(alertaServiceMock.obtenerFotoEvidencia).toHaveBeenCalledWith('202611/trabajo-50.jpg');
    expect(component.alertaSeleccionada?.id).toBe(12);

    const panelText = (fixture.nativeElement as HTMLElement).querySelector('.review-panel')?.textContent || '';
    expect(panelText).toContain('Excel vs. Terreno');
    expect(panelText).toContain('12345');
    expect(panelText).toContain('MED-001');
    expect(panelText).toContain('MED-999');

    component.observacionSupervisor = 'Aprobado tras revisar foto';
    component.resolverAlertaSeleccionada('APROBAR_MEDIDOR');

    expect(alertaServiceMock.resolverAlerta).toHaveBeenCalledWith(
      12,
      'APROBAR_MEDIDOR',
      'Aprobado tras revisar foto'
    );
    expect(component.alertaSeleccionada).toBeNull();
  });

  it('muestra una Evidencia no disponible y conserva la revisión de la Alerta', () => {
    alertaServiceMock.obtenerFotoEvidencia.mockReturnValue(throwError(() => ({ status: 404 })));
    component.cambiarVista('ALERTAS');
    component.abrirPanelAlerta(alertaMedidorMock);
    fixture.detectChanges();
    const panel = (fixture.nativeElement as HTMLElement).querySelector('.review-panel');
    expect(panel?.textContent).toContain('Evidencia no disponible');
    expect(panel?.textContent).toContain('MED-999');
    expect(panel?.querySelector('img')).toBeNull();
    component.cerrarPanelAlerta();
    expect(component.fotoNoDisponible).toBe(false);
  });

  it('exporta novedades .xlsx aplicando filtros de fechas y Tipo de Trabajo', () => {
    vi.spyOn(URL, 'createObjectURL').mockReturnValue('blob:http://localhost/export.xlsx');
    vi.spyOn(URL, 'revokeObjectURL').mockImplementation(() => {});

    component.filtros.fecha_desde = '2026-11-01';
    component.filtros.fecha_hasta = '2026-11-30';
    component.filtros.tipo = 'CORTE';

    component.exportarNovedades();

    expect(trabajoServiceMock.exportarNovedades).toHaveBeenCalledWith({
      fecha_desde: '2026-11-01',
      fecha_hasta: '2026-11-30',
      tipo: 'CORTE'
    });
  });

  it('pasa el filtro tipo a obtenerTrabajos al filtrar el listado', () => {
    trabajoServiceMock.obtenerTrabajos.mockClear();

    component.filtros.fecha_desde = '2026-11-01';
    component.filtros.fecha_hasta = '2026-11-30';
    component.filtros.cuadrilla_id = '3';
    component.filtros.tipo = 'LECTURA';

    component.cambiarFiltros();

    expect(trabajoServiceMock.obtenerTrabajos).toHaveBeenCalledWith({
      vista: 'PENDIENTES',
      fecha_desde: '2026-11-01',
      fecha_hasta: '2026-11-30',
      cuadrilla_id: '3',
      tipo: 'LECTURA',
      limit: 250,
      offset: 0
    });
  });

  it('consulta Todos con búsqueda y Resultado sin enviar una vista inválida', () => {
    component.busqueda = '  AV-50  ';
    component.resultado = 'COMPLETADO';
    component.cambiarVista('ALL');
    expect(trabajoServiceMock.obtenerTrabajos).toHaveBeenLastCalledWith(expect.objectContaining({
      vista: undefined,
      busqueda: 'AV-50',
      resultado: 'COMPLETADO',
      offset: 0
    }));
  });

  it('renderiza el listado al completar una respuesta asíncrona', async () => {
    const respuesta = new Subject();
    trabajoServiceMock.obtenerTrabajos.mockReturnValueOnce(respuesta);
    fixture.autoDetectChanges();
    component.cargarTrabajos();

    respuesta.next({
      success: true, total: 1, conteos: {},
      data: [{ id: 805, tipo: 'LECTURA', resultado: 'PENDIENTE' }]
    });
    respuesta.complete();
    await fixture.whenStable();

    expect(fixture.nativeElement.querySelector('.id-cell').textContent).toContain('#805');
  });

  it('limita el despacho a la selección de la página y la descarta al recargar', () => {
    component.alternarSeleccion(1, true);
    component.iniciarDespacho();
    expect(component.despacho).toEqual([1]);
    component.finalizarDespacho(1);
    expect(component.seleccion.size).toBe(0);
    expect(component.despacho).toEqual([]);
  });
});
