import { TestBed } from '@angular/core/testing';
import { HttpClient } from '@angular/common/http';
import { ImportacionService } from './importacion';

describe('ImportacionService', () => {
  let service: ImportacionService;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [
        ImportacionService,
        { provide: HttpClient, useValue: { post: () => {} } }
      ]
    });
    service = TestBed.inject(ImportacionService);
  });

  it('should be created', () => {
    expect(service).toBeTruthy();
  });
});
