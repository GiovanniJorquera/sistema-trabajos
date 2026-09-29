import { ComponentFixture, TestBed } from '@angular/core/testing';
import { Importacion } from './importacion';

describe('Importacion', () => {
  let component: Importacion;
  let fixture: ComponentFixture<Importacion>;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [Importacion],
    }).compileComponents();

    fixture = TestBed.createComponent(Importacion);
    component = fixture.componentInstance;
    await fixture.whenStable();
  });

  it('should create', () => {
    expect(component).toBeTruthy();
  });
});
