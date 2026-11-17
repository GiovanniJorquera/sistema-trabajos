package cl.sistematrabajos.app.network

import com.google.gson.Gson
import com.google.gson.GsonBuilder
import com.google.gson.JsonDeserializationContext
import com.google.gson.JsonDeserializer
import com.google.gson.JsonElement
import com.google.gson.JsonParseException
import java.lang.reflect.Type

object ApiGson {
    fun create(): Gson {
        val booleanAdapter = FlexibleBooleanAdapter()
        return GsonBuilder()
            .serializeNulls()
            .registerTypeAdapter(Boolean::class.java, booleanAdapter)
            .registerTypeAdapter(Boolean::class.javaPrimitiveType!!, booleanAdapter)
            .create()
    }
}

private class FlexibleBooleanAdapter : JsonDeserializer<Boolean> {
    override fun deserialize(
        json: JsonElement?,
        typeOfT: Type?,
        context: JsonDeserializationContext?
    ): Boolean? {
        if (json == null || json.isJsonNull) return null
        val value = json.asJsonPrimitive
        return when {
            value.isBoolean -> value.asBoolean
            value.isNumber -> value.asInt != 0
            value.isString -> when (value.asString.trim().lowercase()) {
                "true", "1" -> true
                "false", "0" -> false
                else -> throw JsonParseException("Valor booleano inválido: ${value.asString}")
            }
            else -> throw JsonParseException("Valor booleano inválido")
        }
    }
}
