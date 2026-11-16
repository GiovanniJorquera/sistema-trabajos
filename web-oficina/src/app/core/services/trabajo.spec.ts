import { TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { provideHttpClientTesting, HttpTestingController } from '@angular/common/http/testing';
import { TrabajoService, FiltrosTrabajos, CuadrillaCarga, RespuestaTrabajos } from './trabajo';
import { environment } from '../../../environments/environment';

describe('TrabajoService (Costura 4 - Cliente HTTP Angular)', () => {
  let service: TrabajoService;
  let httpTesting: HttpTestingController;
  const baseUrl = `${environment.apiUrl}/trabajos`;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [
        TrabajoService,
        provideHttpClient(),
        provideHttpClientTesting()
      ]
    });

    service = TestBed.inject(TrabajoService);
    httpTesting = TestBed.inject(HttpTestingController);
  });

  afterEach(() => {
    httpTesting.verify();
  });

  it('debe crearse correctamente', () => {
    expect(service).toBeTruthy();
  });

  describe('obtenerTrabajos()', () => {
    it('debe enviar GET con los query params formateados y recortar espacios en búsqueda', () => {
      const filtros: FiltrosTrabajos = {
        vista: 'CORTE',
        tipo: 'CORTE',
        resultado: 'EFECTIVO',
        busqueda: '  100023  ',
        fecha_desde: '2026-11-01',
        fecha_hasta: '2026-11-15',
        cuadrilla_id: '10',
        limit: 25,
        offset: 50
      };

      const respuestaEsperada: RespuestaTrabajos = {
        success: true,
        total: 1,
        conteos: { PENDIENTES: 0, CORTE: 1, REPOSICION: 0, FALLIDAS: 0 },
        limit: 25,
        offset: 50,
        data: [{ id: 101, aviso: '100023', tipo: 'CORTE' }]
      };

      service.obtenerTrabajos(filtros).subscribe(res => {
        expect(res.success).toBe(true);
        expect(res.total).toBe(1);
        expect(res.data.length).toBe(1);
        expect(res.data[0].aviso).toBe('100023');
      });

      const req = httpTesting.expectOne(request => {
        return request.url === baseUrl && request.method === 'GET';
      });

      expect(req.request.params.get('vista')).toBe('CORTE');
      expect(req.request.params.get('tipo')).toBe('CORTE');
      expect(req.request.params.get('resultado')).toBe('EFECTIVO');
      expect(req.request.params.get('busqueda')).toBe('100023'); // Trimmed
      expect(req.request.params.get('fecha_desde')).toBe('2026-11-01');
      expect(req.request.params.get('fecha_hasta')).toBe('2026-11-15');
      expect(req.request.params.get('cuadrilla')).toBe('10');
      expect(req.request.params.get('limit')).toBe('25');
      expect(req.request.params.get('offset')).toBe('50');

      req.flush(respuestaEsperada);
    });

    it('debe omitir parámetros que no estén definidos en el objeto filtros', () => {
      const filtros: FiltrosTrabajos = {
        vista: 'PENDIENTES'
      };

      service.obtenerTrabajos(filtros).subscribe(res => {
        expect(res.success).toBe(true);
      });

      const req = httpTesting.expectOne(request => {
        return request.url === baseUrl && request.method === 'GET';
      });

      expect(req.request.params.has('vista')).toBe(true);
      expect(req.request.params.get('vista')).toBe('PENDIENTES');
      expect(req.request.params.has('tipo')).toBe(false);
      expect(req.request.params.has('busqueda')).toBe(false);
      expect(req.request.params.has('cuadrilla')).toBe(false);
      expect(req.request.params.has('limit')).toBe(false);
      expect(req.request.params.has('offset')).toBe(false);

      req.flush({ success: true, total: 0, conteos: {}, limit: 50, offset: 0, data: [] });
    });
  });

  describe('obtenerCargaCuadrillas()', () => {
    it('debe enviar GET a /cuadrillas-carga y retornar métricas de cuadrillas con líder', () => {
      const mockCuadrillas: CuadrillaCarga[] = [
        {
          id: 10,
          nombre: 'Cuadrilla Norte Alfa',
          activa: true,
          lider_id: 2,
          lider_nombre: 'Carlos Gómez',
          total_trabajadores: 4,
          trabajos_pendientes: 8,
          total_trabajos_asignados: 12
        }
      ];

      service.obtenerCargaCuadrillas().subscribe(res => {
        expect(res.success).toBe(true);
        expect(res.total).toBe(1);
        expect(res.data.length).toBe(1);
        expect(res.data[0].lider_nombre).toBe('Carlos Gómez');
        expect(res.data[0].trabajos_pendientes).toBe(8);
      });

      const req = httpTesting.expectOne(`${baseUrl}/cuadrillas-carga`);
      expect(req.request.method).toBe('GET');

      req.flush({ success: true, total: 1, data: mockCuadrillas });
    });
  });

  describe('asignarCuadrilla()', () => {
    it('debe enviar PUT a /:id/cuadrilla con el cuadrilla_id en el payload', () => {
      const trabajoId = 101;
      const cuadrillaId = 10;

      service.asignarCuadrilla(trabajoId, cuadrillaId).subscribe(res => {
        expect(res.success).toBe(true);
        expect(res.data.cuadrilla_id).toBe(10);
      });

      const req = httpTesting.expectOne(`${baseUrl}/${trabajoId}/cuadrilla`);
      expect(req.request.method).toBe('PUT');
      expect(req.request.body).toEqual({ cuadrilla_id: 10 });

      req.flush({
        success: true,
        message: 'Cuadrilla asignada correctamente',
        data: { id: trabajoId, cuadrilla_id: 10, cuadrilla_nombre: 'Cuadrilla Norte Alfa' }
      });
    });

    it('debe permitir desasignar enviando cuadrilla_id: null', () => {
      const trabajoId = 102;

      service.asignarCuadrilla(trabajoId, null).subscribe(res => {
        expect(res.success).toBe(true);
        expect(res.data.cuadrilla_id).toBeNull();
      });

      const req = httpTesting.expectOne(`${baseUrl}/${trabajoId}/cuadrilla`);
      expect(req.request.method).toBe('PUT');
      expect(req.request.body).toEqual({ cuadrilla_id: null });

      req.flush({
        success: true,
        message: 'Trabajo desasignado correctamente',
        data: { id: trabajoId, cuadrilla_id: null, cuadrilla_nombre: null }
      });
    });
  });

  describe('asignarCuadrillaMasivo()', () => {
    it('debe enviar POST a /asignar-masivo con trabajo_ids y cuadrilla_id', () => {
      const trabajoIds = [101, 102, 103];
      const cuadrillaId = 20;

      service.asignarCuadrillaMasivo(trabajoIds, cuadrillaId).subscribe(res => {
        expect(res.success).toBe(true);
        expect(res.message).toContain('exitosamente');
      });

      const req = httpTesting.expectOne(`${baseUrl}/asignar-masivo`);
      expect(req.request.method).toBe('POST');
      expect(req.request.body).toEqual({
        trabajo_ids: [101, 102, 103],
        cuadrilla_id: 20
      });

      req.flush({
        success: true,
        message: '3 trabajos despachados exitosamente'
      });
    });

    it('debe permitir desasignación masiva enviando cuadrilla_id: null', () => {
      const trabajoIds = [105, 106];

      service.asignarCuadrillaMasivo(trabajoIds, null).subscribe(res => {
        expect(res.success).toBe(true);
      });

      const req = httpTesting.expectOne(`${baseUrl}/asignar-masivo`);
      expect(req.request.method).toBe('POST');
      expect(req.request.body).toEqual({
        trabajo_ids: [105, 106],
        cuadrilla_id: null
      });

      req.flush({
        success: true,
        message: 'Trabajos desasignados exitosamente'
      });
    });
  });
});
