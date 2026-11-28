import { TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { AlertaService } from './alerta';
import { environment } from '../../../environments/environment';

describe('AlertaService', () => {
  let service: AlertaService;
  let httpMock: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting()]
    });
    service = TestBed.inject(AlertaService);
    httpMock = TestBed.inject(HttpTestingController);
  });

  afterEach(() => {
    httpMock.verify();
  });

  it('obtenerAlertas envia filtros estado y tipo_alerta', () => {
    service.obtenerAlertas({ estado: 'PENDIENTE', tipo_alerta: 'MEDIDOR_DISCREPANTE' }).subscribe(res => {
      expect(res.success).toBe(true);
      expect(res.pendientes).toBe(2);
    });

    const req = httpMock.expectOne(
      r => r.url === `${environment.apiUrl}/alertas` &&
        r.params.get('estado') === 'PENDIENTE' &&
        r.params.get('tipo_alerta') === 'MEDIDOR_DISCREPANTE'
    );
    expect(req.request.method).toBe('GET');
    req.flush({ success: true, pendientes: 2, total: 0, data: [] });
  });

  it('resolverAlerta envia accion y observacion_supervisor por POST', () => {
    service.resolverAlerta(12, 'APROBAR_MEDIDOR', 'Validado en foto').subscribe(res => {
      expect(res.success).toBe(true);
    });

    const req = httpMock.expectOne(`${environment.apiUrl}/alertas/12/resolver`);
    expect(req.request.method).toBe('POST');
    expect(req.request.body).toEqual({
      accion: 'APROBAR_MEDIDOR',
      observacion_supervisor: 'Validado en foto'
    });
    req.flush({ success: true, alerta: { id: 12, estado: 'RESUELTA' } });
  });

  it('obtenerFotoEvidencia solicita blob desde /api/evidencias/:fotoUrl', () => {
    const fakeBlob = new Blob(['img'], { type: 'image/jpeg' });
    service.obtenerFotoEvidencia('202611/trabajo-50.jpg').subscribe(blob => {
      expect(blob.size).toBe(3);
    });

    const req = httpMock.expectOne(`${environment.apiUrl}/evidencias/202611/trabajo-50.jpg`);
    expect(req.request.method).toBe('GET');
    expect(req.request.responseType).toBe('blob');
    req.flush(fakeBlob);
  });
});
