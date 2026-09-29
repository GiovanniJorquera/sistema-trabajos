import { TestBed } from '@angular/core/testing';
import { Importacion } from './importacion';

describe('Importacion', () => {
  let service: Importacion;

  beforeEach(() => {
    TestBed.configureTestingModule({});
    service = TestBed.inject(Importacion);
  });

  it('should be created', () => {
    expect(service).toBeTruthy();
  });
});
