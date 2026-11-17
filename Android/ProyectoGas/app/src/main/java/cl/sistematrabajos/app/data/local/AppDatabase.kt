package cl.sistematrabajos.app.data.local

import android.content.Context
import androidx.room.Database
import androidx.room.Room
import androidx.room.RoomDatabase
import cl.sistematrabajos.app.data.local.dao.EvidenciaSyncDao
import cl.sistematrabajos.app.data.local.dao.MotivoFalloDao
import cl.sistematrabajos.app.data.local.dao.ResultadoSyncDao
import cl.sistematrabajos.app.data.local.dao.TrabajoDao
import cl.sistematrabajos.app.data.local.entity.EvidenciaSyncEntity
import cl.sistematrabajos.app.data.local.entity.MotivoFalloEntity
import cl.sistematrabajos.app.data.local.entity.ResultadoSyncEntity
import cl.sistematrabajos.app.data.local.entity.TrabajoEntity

@Database(
    entities = [
        TrabajoEntity::class,
        ResultadoSyncEntity::class,
        MotivoFalloEntity::class,
        EvidenciaSyncEntity::class
    ],
    version = 1,
    exportSchema = false
)
abstract class AppDatabase : RoomDatabase() {

    abstract fun trabajoDao(): TrabajoDao
    abstract fun resultadoSyncDao(): ResultadoSyncDao
    abstract fun motivoFalloDao(): MotivoFalloDao
    abstract fun evidenciaSyncDao(): EvidenciaSyncDao

    companion object {
        @Volatile
        private var INSTANCE: AppDatabase? = null

        fun getInstance(context: Context): AppDatabase {
            return INSTANCE ?: synchronized(this) {
                val instance = Room.databaseBuilder(
                    context.applicationContext,
                    AppDatabase::class.java,
                    "sistema_trabajos_local.db"
                )
                    .fallbackToDestructiveMigration()
                    .build()
                INSTANCE = instance
                instance
            }
        }
    }
}
