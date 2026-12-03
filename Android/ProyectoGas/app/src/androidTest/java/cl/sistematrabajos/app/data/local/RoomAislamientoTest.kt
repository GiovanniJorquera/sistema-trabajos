package cl.sistematrabajos.app.data.local

import androidx.room.Room
import androidx.sqlite.db.SupportSQLiteDatabase
import androidx.sqlite.db.SupportSQLiteOpenHelper
import androidx.sqlite.db.framework.FrameworkSQLiteOpenHelperFactory
import androidx.test.ext.junit.runners.AndroidJUnit4
import androidx.test.platform.app.InstrumentationRegistry
import kotlinx.coroutines.runBlocking
import org.junit.Assert.*
import org.junit.Test
import org.junit.runner.RunWith
import java.io.File
import java.util.UUID

@RunWith(AndroidJUnit4::class)
class RoomAislamientoTest {
    private val context = InstrumentationRegistry.getInstrumentation().targetContext

    @Test fun conservaDatosHeredadosDesdeRoom1Y2YSeparaPropietarios() = runBlocking {
        for (version in listOf(1, 2)) {
            val nombre = "prueba-aislamiento-" + UUID.randomUUID()
            val evidencia = File.createTempFile("evidencia-heredada-", ".jpg", context.cacheDir)
            evidencia.writeText("evidencia sin propietario")
            try {
                crearEsquemaAnterior(nombre, version, evidencia.path)
                conRoom(nombre) { db ->
                    val a = RoomCierreQueueStore(db.cierrePendienteDao(), "usuario:1")
                    val b = RoomCierreQueueStore(db.cierrePendienteDao(), "usuario:2")
                    val legado = db.openHelper.writableDatabase.query("SELECT * FROM cierres_pendientes WHERE owner IS NULL").use { c ->
                        assertTrue(c.moveToFirst())
                        assertEquals("heredado", c.getString(c.getColumnIndexOrThrow("clientEventId")))
                        c.getString(c.getColumnIndexOrThrow("fotoLocalPath"))
                    }
                    assertEquals(evidencia.path, legado)
                    assertTrue(evidencia.isFile)
                    assertTrue(a.getPendingSync().isEmpty())
                    assertTrue(b.getPendingSync().isEmpty())
                    val base = CierrePendienteEntity("a", 7, "2026-12-03T13:40:00Z", -33.0, -70.0,
                        null, null, false, null, false, "CIERRE", "COMPLETADO", null, evidencia.path)
                    a.enqueue(base)
                    b.enqueue(base.copy(clientEventId = "b"))
                    b.markAsSynced("a")
                    assertNull(b.getByClientEventId("a"))
                    assertEquals(listOf("a"), a.getPendingSync().map { it.clientEventId })
                    assertEquals(listOf("b"), b.getPendingSync().map { it.clientEventId })

                    val cacheA = RoomTrabajoCacheStore(db.trabajoDao(), "usuario:1")
                    val cacheB = RoomTrabajoCacheStore(db.trabajoDao(), "usuario:2")
                    assertFalse(cacheA.hasCache())
                    assertFalse(cacheB.hasCache())
                    if (version == 2) db.openHelper.writableDatabase.query("SELECT aviso FROM trabajos_cache").use { cursor ->
                        assertTrue(cursor.moveToFirst())
                        assertEquals("LEGADO", cursor.getString(0))
                    }
                    val trabajo = cl.sistematrabajos.app.model.Trabajo(
                        7, "CC", "A", "2026-12-03", null, "CORTE", null, null, null, null, null, null
                    )
                    cacheA.replaceAll(listOf(trabajo))
                    cacheB.replaceAll(listOf(trabajo.copy(aviso = "B")))
                    assertEquals("A", cacheA.getById(7)?.aviso)
                    assertEquals("B", cacheB.getById(7)?.aviso)
                    cacheB.replaceAll(emptyList())
                    assertEquals("A", cacheA.getById(7)?.aviso)
                }
                conRoom(nombre) { reiniciada ->
                    assertEquals(listOf("a"), RoomCierreQueueStore(reiniciada.cierrePendienteDao(), "usuario:1")
                        .getPendingSync().map { it.clientEventId })
                    assertNull(RoomCierreQueueStore(reiniciada.cierrePendienteDao(), "usuario:1").getByClientEventId("heredado"))
                }
            } finally {
                context.deleteDatabase(nombre)
                evidencia.delete()
            }
        }
    }

    private suspend fun conRoom(nombre: String, bloque: suspend (AppDatabase) -> Unit) {
        val db = Room.databaseBuilder(context, AppDatabase::class.java, nombre)
            .addMigrations(AppDatabase.MIGRATION_1_2, AppDatabase.MIGRATION_2_3).build()
        try {
            bloque(db)
        } finally {
            db.close()
        }
    }

    private fun crearEsquemaAnterior(nombre: String, version: Int, foto: String) {
        val callback = object : SupportSQLiteOpenHelper.Callback(version) {
            override fun onCreate(db: SupportSQLiteDatabase) {
                db.execSQL("""
                    CREATE TABLE cierres_pendientes (
                        clientEventId TEXT NOT NULL PRIMARY KEY, trabajoId INTEGER NOT NULL, cerradoEn TEXT NOT NULL,
                        gpsLat REAL NOT NULL, gpsLng REAL NOT NULL, indiceConsumo TEXT, indiceOcrSugerido TEXT,
                        corregidoPorTrabajador INTEGER NOT NULL, medidorDetectado TEXT, hayDiscrepanciaMedidor INTEGER NOT NULL,
                        accion TEXT NOT NULL, resultado TEXT NOT NULL, numeroSello TEXT, fotoLocalPath TEXT NOT NULL,
                        synced INTEGER NOT NULL, createdAtEpochMs INTEGER NOT NULL
                    )
                """.trimIndent())
                db.execSQL("INSERT INTO cierres_pendientes VALUES ('heredado', 7, '2026-12-03', -33, -70, NULL, NULL," +
                    " 0, NULL, 0, 'CORTE', 'COMPLETADO', NULL, ?, 0, 1)", arrayOf(foto))
                if (version == 2) {
                    AppDatabase.MIGRATION_1_2.migrate(db)
                    db.execSQL("INSERT INTO trabajos_cache (id, cuentaContrato, aviso, fecha, tipo, updatedAtEpochMs)" +
                        " VALUES (7, 'CC', 'LEGADO', '2026-12-03', 'CORTE', 1)")
                }
            }

            override fun onUpgrade(db: SupportSQLiteDatabase, oldVersion: Int, newVersion: Int) = Unit
        }
        val config = SupportSQLiteOpenHelper.Configuration.builder(context).name(nombre).callback(callback).build()
        FrameworkSQLiteOpenHelperFactory().create(config).use { it.writableDatabase }
    }
}
