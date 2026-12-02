import { finalize } from 'rxjs';
import { Component, OnInit, ElementRef, viewChild, inject, ChangeDetectorRef } from '@angular/core';
import { CommonModule } from '@angular/common';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { OficinaLayout } from '../../shared/oficina-layout';
import { FormsModule } from '@angular/forms';
import { Router } from '@angular/router';
import { UsuarioService, Usuario } from '../../core/services/usuario';
import { AuthService } from '../../core/services/auth';

@Component({
  selector: 'app-usuarios',
  standalone: true,
  imports: [CommonModule, FormsModule, OficinaLayout],
  templateUrl: './usuarios.html',
  styleUrls: ['../../shared/oficina-admin.scss']
})
export class UsuariosComponent implements OnInit {
  private readonly cambio = inject(ChangeDetectorRef);
  usuarios: Usuario[] = [];
  trabajadores: any[] = [];
  cargando = false;
  guardando = false;
  modalAbierto = false;
  readonly sesion = inject(AuthService).usuarioActual$.pipe(takeUntilDestroyed());
  mensaje = '';
  tipoMensaje: 'success' | 'danger' = 'success';
  usuarioActual: any = null;

  filtroTexto = '';
  filtroRol = '';

  // Control del modal / drawer
  readonly editor = viewChild.required<ElementRef<HTMLDialogElement>>('editor');
  editando = false;
  usuarioSeleccionadoId: number | null = null;

  // Formulario
  formData = {
    nombre_usuario: '',
    password: '',
    rol: 'CONTADOR',
    trabajador_id: null as number | null,
    activo: true
  };

  readonly rolesDisponibles = [
    { valor: 'ADMIN', etiqueta: 'Administrador (Control Total)' },
    { valor: 'CONTADOR', etiqueta: 'Contador (Consulta de trabajos)' },
    { valor: 'TRABAJADOR', etiqueta: 'Trabajador en Terreno (App Móvil)' },
    { valor: 'OFICINA', etiqueta: 'Operador de Oficina' }
  ];

  constructor(
    private usuarioService: UsuarioService,
    private authService: AuthService,
    private router: Router
  ) {}

  ngOnInit(): void {
    this.sesion.subscribe(user => this.usuarioActual = user);

    this.cargarUsuarios();
    this.cargarTrabajadores();
  }

  cargarUsuarios(): void {
    this.cargando = true;
    this.usuarioService.listarUsuarios().pipe(finalize(() => this.cambio.markForCheck())).subscribe({
      next: res => {
        this.cargando = false;
        this.usuarios = res.success ? res.data.map(u => ({ ...u, activo: Boolean(u.activo) })) : [];
      },
      error: err => {
        this.cargando = false;
        this.mostrarAlerta(err.error?.message || 'Error al cargar usuarios.', 'danger');
      }
    });
  }

  cargarTrabajadores(): void {
    this.usuarioService.listarTrabajadores().pipe(finalize(() => this.cambio.markForCheck())).subscribe({
      next: res => {
        this.trabajadores = res.success ? res.data : [];
      },
      error: () => this.mostrarAlerta('No se pudieron cargar los Trabajadores.', 'danger')
    });
  }

  get usuariosFiltrados(): Usuario[] {
    let list = this.usuarios;
    if (this.filtroRol) {
      list = list.filter(u => u.rol === this.filtroRol);
    }
    if (this.filtroTexto.trim()) {
      const q = this.filtroTexto.toLowerCase().trim();
      list = list.filter(u =>
        u.nombre_usuario.toLowerCase().includes(q) ||
        (u.trabajador_nombre && u.trabajador_nombre.toLowerCase().includes(q)) ||
        (u.cuadrilla_nombre && u.cuadrilla_nombre.toLowerCase().includes(q))
      );
    }
    return list;
  }

  abrirModalCrear(): void {
    this.editando = false;
    this.usuarioSeleccionadoId = null;
    this.formData = {
      nombre_usuario: '',
      password: '',
      rol: 'CONTADOR',
      trabajador_id: null,
      activo: true
    };
    this.mensaje = '';
    this.modalAbierto = true;
    this.editor().nativeElement.showModal();
  }

  abrirModalEditar(u: Usuario): void {
    this.editando = true;
    this.usuarioSeleccionadoId = u.id;
    this.formData = {
      nombre_usuario: u.nombre_usuario,
      password: '', // Dejar en blanco si no se desea cambiar
      rol: u.rol,
      trabajador_id: u.trabajador_id,
      activo: u.activo
    };
    this.mensaje = '';
    this.modalAbierto = true;
    this.editor().nativeElement.showModal();
  }

  cerrarModal(): void {
    this.editor().nativeElement.close();
  }

  cancelarEdicion(event: Event): void {
    if (this.guardando) event.preventDefault();
  }

  guardarUsuario(): void {
    if (this.guardando) return;
    if (!this.formData.nombre_usuario.trim() || !this.formData.rol) {
      this.mostrarAlerta('Completa los campos obligatorios.', 'danger');
      return;
    }

    if (!this.editando && !this.formData.password.trim()) {
      this.mostrarAlerta('La contraseña es obligatoria para nuevos usuarios.', 'danger');
      return;
    }

    this.guardando = true;
    if (this.editando && this.usuarioSeleccionadoId) {
      this.usuarioService.actualizarUsuario(this.usuarioSeleccionadoId, {
        nombre_usuario: this.formData.nombre_usuario,
        rol: this.formData.rol,
        trabajador_id: this.formData.rol === 'TRABAJADOR' ? this.formData.trabajador_id : null,
        activo: this.formData.activo,
        password: this.formData.password || undefined
      }).pipe(finalize(() => this.cambio.markForCheck())).subscribe({
        next: () => {
          this.guardando = false;
          this.mostrarAlerta('Usuario actualizado con éxito.', 'success');
          this.cerrarModal();
          this.cargarUsuarios();
        },
        error: err => {
          this.guardando = false;
          this.mostrarAlerta(err.error?.message || 'Error al actualizar usuario.', 'danger');
        }
      });
    } else {
      this.usuarioService.crearUsuario({
        nombre_usuario: this.formData.nombre_usuario,
        password: this.formData.password,
        rol: this.formData.rol,
        trabajador_id: this.formData.rol === 'TRABAJADOR' ? this.formData.trabajador_id : null,
        activo: this.formData.activo
      }).pipe(finalize(() => this.cambio.markForCheck())).subscribe({
        next: () => {
          this.guardando = false;
          this.mostrarAlerta('Usuario creado con éxito.', 'success');
          this.cerrarModal();
          this.cargarUsuarios();
        },
        error: err => {
          this.guardando = false;
          this.mostrarAlerta(err.error?.message || 'Error al crear usuario.', 'danger');
        }
      });
    }
  }

  toggleEstado(u: Usuario): void {
    if (this.guardando || u.id === this.usuarioActual?.id) return;
    this.guardando = true;
    const nuevoEstado = !u.activo;
    this.usuarioService.cambiarEstado(u.id, nuevoEstado).pipe(finalize(() => this.cambio.markForCheck())).subscribe({
      next: () => {
        this.guardando = false;
        u.activo = nuevoEstado;
        this.mostrarAlerta(`Usuario ${u.nombre_usuario} ${nuevoEstado ? 'activado' : 'desactivado'}.`, 'success');
      },
      error: err => {
        this.guardando = false;
        this.mostrarAlerta(err.error?.message || 'Error al cambiar estado.', 'danger');
      }
    });
  }

  mostrarAlerta(texto: string, tipo: 'success' | 'danger'): void {
    this.mensaje = texto;
    this.tipoMensaje = tipo;
    setTimeout(() => {
      if (this.mensaje === texto) {
        this.mensaje = '';
        this.cambio.markForCheck();
      }
    }, 4500);
  }

  cerrarSesion(): void {
    this.authService.logout();
    this.router.navigate(['/login']);
  }
}
