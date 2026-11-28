package cl.sistematrabajos.app.network

import cl.sistematrabajos.app.data.local.TokenManager

object ApiServiceDecoratorFactory {
    fun wrap(realApi: ApiService, tokenManager: TokenManager): ApiService = realApi
}
