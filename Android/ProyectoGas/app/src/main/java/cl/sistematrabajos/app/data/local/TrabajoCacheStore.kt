package cl.sistematrabajos.app.data.local

import cl.sistematrabajos.app.model.Trabajo

interface TrabajoCacheStore {
    suspend fun replaceAll(trabajos: List<Trabajo>)
    suspend fun upsertAll(trabajos: List<Trabajo>)
    suspend fun getTrabajos(tipo: String? = null, vista: String? = null): List<Trabajo>
    suspend fun getById(id: Int): Trabajo?
    suspend fun hasCache(): Boolean
    suspend fun updateClosureStatus(id: Int, accion: String, resultado: String) = Unit
}

class RoomTrabajoCacheStore(private val dao: TrabajoDao, private val owner: String) : TrabajoCacheStore {

    override suspend fun replaceAll(trabajos: List<Trabajo>) {
        dao.replaceAll(owner, trabajos.map { it.toEntity(owner) })
    }

    override suspend fun upsertAll(trabajos: List<Trabajo>) {
        if (trabajos.isNotEmpty()) {
            dao.upsertAll(trabajos.map { it.toEntity(owner) })
        }
    }

    override suspend fun getTrabajos(tipo: String?, vista: String?): List<Trabajo> {
        val all = dao.getAll(owner).map { it.toModel() }
        return filterTrabajos(all, tipo, vista)
    }

    override suspend fun getById(id: Int): Trabajo? = dao.getById(owner, id)?.toModel()

    override suspend fun hasCache(): Boolean = dao.count(owner) > 0

    override suspend fun updateClosureStatus(id: Int, accion: String, resultado: String) {
        dao.updateClosureStatus(owner = owner, id = id, accion = accion, resultado = resultado)
    }

    companion object {
        fun filterTrabajos(lista: List<Trabajo>, tipo: String?, vista: String?): List<Trabajo> {
            return lista.filter { t ->
                val matchesTipo = tipo.isNullOrBlank() || t.tipo.trim().equals(tipo.trim(), ignoreCase = true)
                val res = t.resultado?.trim()?.uppercase()
                val matchesVista = when (vista?.trim()?.uppercase()) {
                    null, "", "TODOS" -> true
                    "PENDIENTES" -> res.isNullOrEmpty() || res == "PENDIENTE" || res == "POR_REVISAR"
                    "REALIZADOS" -> res == "COMPLETADO"
                    "FALLIDAS" -> res == "FALLIDO"
                    "CORTE" -> t.tipo.trim().equals("CORTE", ignoreCase = true) && res == "COMPLETADO"
                    "REPOSICION" -> t.tipo.trim().equals("REPOSICION", ignoreCase = true) && res == "COMPLETADO"
                    else -> true
                }
                matchesTipo && matchesVista
            }
        }
    }
}

object EmptyTrabajoCacheStore : TrabajoCacheStore {
    override suspend fun replaceAll(trabajos: List<Trabajo>) = Unit
    override suspend fun upsertAll(trabajos: List<Trabajo>) = Unit
    override suspend fun getTrabajos(tipo: String?, vista: String?): List<Trabajo> = emptyList()
    override suspend fun getById(id: Int): Trabajo? = null
    override suspend fun hasCache(): Boolean = false
}
