import { finalize } from 'rxjs';
import { Component, ChangeDetectorRef, inject } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { Router } from '@angular/router';
import { AuthService } from '../../../core/services/auth';

@Component({
  selector: 'app-login',
  standalone: true,
  imports: [CommonModule, FormsModule],
  templateUrl: './login.html',
  styleUrls: ['./login.scss']
})
export class LoginComponent {
  private readonly cambio = inject(ChangeDetectorRef);
  credenciales = {
    nombre_usuario: '',
    password: ''
  };
  mensajeError = '';
  cargando = false;

  constructor(private authService: AuthService, private router: Router) {}

  iniciarSesion() {
    this.mensajeError = '';
    this.cargando = true;

    this.authService.login(this.credenciales).pipe(finalize(() => this.cambio.markForCheck())).subscribe({
      next: (respuesta) => {
        this.cargando = false;
        if (respuesta.success) {
          this.router.navigate(['/trabajos']);
        }
      },
      error: (error) => {
        this.cargando = false;
        this.mensajeError = 'Usuario o contraseña incorrectos';
        console.error(error);
      }
    });
  }
}
