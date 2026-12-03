package cl.sistematrabajos.app.network


object ApiServiceDecoratorFactory {
    fun wrap(realApi: ApiService, token: String?): ApiService = realApi
}
