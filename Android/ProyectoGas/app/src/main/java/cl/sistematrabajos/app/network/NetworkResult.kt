package cl.sistematrabajos.app.network

sealed class NetworkResult<out T> {
    data class Success<out T>(val data: T) : NetworkResult<T>()
    data class Error(val message: String, val code: Int? = null) : NetworkResult<Nothing>()
    object NetworkError : NetworkResult<Nothing>()
    object Unauthorized : NetworkResult<Nothing>()
    object Loading : NetworkResult<Nothing>()
}
