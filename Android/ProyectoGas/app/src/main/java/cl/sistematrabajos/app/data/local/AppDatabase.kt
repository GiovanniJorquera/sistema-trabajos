package cl.sistematrabajos.app.data.local

import android.content.Context
import androidx.room.Database
import androidx.room.Room
import androidx.room.RoomDatabase
import androidx.room.migration.Migration
import androidx.sqlite.db.SupportSQLiteDatabase

@Database(
    entities = [CierrePendienteEntity::class, TrabajoEntity::class],
    version = 2,
    exportSchema = false
)
abstract class AppDatabase : RoomDatabase() {

    abstract fun cierrePendienteDao(): CierrePendienteDao
    abstract fun trabajoDao(): TrabajoDao

    companion object {
        @Volatile
        private var INSTANCE: AppDatabase? = null

        val MIGRATION_1_2 = object : Migration(1, 2) {
            override fun migrate(db: SupportSQLiteDatabase) {
                db.execSQL(
                    """
                    CREATE TABLE IF NOT EXISTS `trabajos_cache` (
                        `id` INTEGER NOT NULL,
                        `cuentaContrato` TEXT NOT NULL,
                        `aviso` TEXT NOT NULL,
                        `fecha` TEXT NOT NULL,
                        `hora` TEXT,
                        `tipo` TEXT NOT NULL,
                        `accion` TEXT,
                        `cuadrillaId` INTEGER,
                        `nombreCuadrilla` TEXT,
                        `estadoPlataforma` TEXT,
                        `estadoRespuesta` TEXT,
                        `resultado` TEXT,
                        `direccion` TEXT,
                        `localidad` TEXT,
                        `medidor` TEXT,
                        `trabajadorId` INTEGER,
                        `trabajadorNombre` TEXT,
                        `esMiRuta` INTEGER,
                        `updatedAtEpochMs` INTEGER NOT NULL,
                        PRIMARY KEY(`id`)
                    )
                    """.trimIndent()
                )
            }
        }

        fun getInstance(context: Context): AppDatabase {
            return INSTANCE ?: synchronized(this) {
                INSTANCE ?: Room.databaseBuilder(
                    context.applicationContext,
                    AppDatabase::class.java,
                    "sistema_trabajos_db"
                )
                    .addMigrations(MIGRATION_1_2)
                    .build()
                    .also { INSTANCE = it }
            }
        }
    }
}
