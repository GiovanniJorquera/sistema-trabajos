package cl.sistematrabajos.app

import android.app.Application

class SistemaTrabajosApp : Application() {
    val container: AppContainer by lazy { AppContainer(this) }
}
