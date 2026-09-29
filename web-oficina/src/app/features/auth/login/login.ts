import { Component } from '@angular/core';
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

    this.authService.login(this.credenciales).subscribe({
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