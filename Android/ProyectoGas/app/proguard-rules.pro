# Reglas R8 / ProGuard para Sistema Trabajos
-keepattributes Signature,InnerClasses,EnclosingMethod
-keepattributes *Annotation*

# Modelos Gson (Retrofit)
-keep class cl.sistematrabajos.app.model.** { *; }
-keepclassmembers class cl.sistematrabajos.app.model.** { *; }

# Retrofit
-keepclassmembers,allowshrinking,allowobfuscation interface * {
    @retrofit2.http.* <methods>;
}
-dontwarn retrofit2.**
-dontwarn okhttp3.**
-dontwarn okio.**
