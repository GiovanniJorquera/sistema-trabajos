plugins {
    alias(libs.plugins.android.application)
    alias(libs.plugins.kotlin.compose)
    alias(libs.plugins.ksp)
}

val capstoneLocal = providers.gradleProperty("sistemaTrabajosDemo").map(String::toBoolean).orElse(false).get()
val apiBaseUrl = providers.gradleProperty("sistemaTrabajosApiUrl")
    .orElse("https://api-sistema-trabajos.onrender.com/").get()
val apiHttps = Regex("""https://[A-Za-z0-9.-]+(?::[0-9]+)?/(?:[A-Za-z0-9/_-]+/)?""")
val apiCapstone = Regex("""http://127\.0\.0\.1:[0-9]+/""")
require(if (capstoneLocal) apiCapstone.matches(apiBaseUrl) else apiHttps.matches(apiBaseUrl)) {
    "Usa una URL HTTPS o, para el APK Capstone, http://127.0.0.1:puerto/"
}

android {
    namespace = "cl.sistematrabajos.app"
    compileSdk {
        version = release(37)
    }

    defaultConfig {
        applicationId = "cl.sistematrabajos.app"
        minSdk = 26
        targetSdk = 37
        versionCode = 1
        versionName = "1.0"
        buildConfigField("String", "API_BASE_URL", "\"$apiBaseUrl\"")
        buildConfigField("boolean", "CAPSTONE_LOCAL", capstoneLocal.toString())

        manifestPlaceholders["androidAppLabel"] = "@string/app_name"
        testInstrumentationRunner = "androidx.test.runner.AndroidJUnitRunner"
    }

    buildTypes {
        debug {
            if (capstoneLocal) {
                applicationIdSuffix = ".capstone"
                versionNameSuffix = "-capstone"
                manifestPlaceholders["androidAppLabel"] = "Sistema Trabajos Capstone"
            }
        }
        release {
            if (capstoneLocal) {
                buildConfigField("String", "API_BASE_URL", "\"https://api-sistema-trabajos.onrender.com/\"")
                buildConfigField("boolean", "CAPSTONE_LOCAL", "false")
            }
            isMinifyEnabled = true
            isShrinkResources = true
            proguardFiles(
                getDefaultProguardFile("proguard-android-optimize.txt"),
                "proguard-rules.pro"
            )
        }
    }
    compileOptions {
        sourceCompatibility = JavaVersion.VERSION_11
        targetCompatibility = JavaVersion.VERSION_11
    }
    buildFeatures {
        compose = true
        buildConfig = true
    }
}

dependencies {
    implementation(libs.androidx.core.ktx)
    implementation(libs.androidx.lifecycle.runtime.ktx)
    implementation(libs.androidx.activity.compose)
    implementation(platform(libs.androidx.compose.bom))
    implementation(libs.androidx.compose.ui)
    implementation(libs.androidx.compose.ui.graphics)
    implementation(libs.androidx.compose.ui.tooling.preview)
    implementation(libs.androidx.compose.material3)

    // Navegación en Compose
    implementation("androidx.navigation:navigation-compose:2.7.7")

    // Lifecycle & ViewModel
    implementation("androidx.lifecycle:lifecycle-viewmodel-compose:2.7.0")
    implementation("androidx.lifecycle:lifecycle-runtime-compose:2.7.0")

    // Networking (Retrofit + OkHttp)
    implementation("com.squareup.retrofit2:retrofit:2.9.0")
    implementation("com.squareup.retrofit2:converter-gson:2.9.0")
    implementation("com.squareup.okhttp3:logging-interceptor:4.12.0")

    // Persistencia de Token JWT (DataStore Preferences)
    implementation("androidx.datastore:datastore-preferences:1.0.0")

    // CameraX (captura fotográfica)
    val cameraxVersion = "1.4.1"
    implementation("androidx.camera:camera-core:$cameraxVersion")
    implementation("androidx.camera:camera-camera2:$cameraxVersion")
    implementation("androidx.camera:camera-lifecycle:$cameraxVersion")
    implementation("androidx.camera:camera-view:$cameraxVersion")

    // Google ML Kit Text Recognition v2 (bundled, 100% offline)
    implementation("com.google.mlkit:text-recognition:16.0.1")

    // Ubicación GPS (Play Services Location)
    implementation("com.google.android.gms:play-services-location:21.3.0")

    // Room (persistencia offline)
    implementation(libs.androidx.room.runtime)
    implementation(libs.androidx.room.ktx)
    ksp(libs.androidx.room.compiler)

    // WorkManager (sincronización en segundo plano)
    implementation(libs.androidx.work.runtime.ktx)

    // Tests
    testImplementation(libs.junit)
    testImplementation("org.jetbrains.kotlinx:kotlinx-coroutines-test:1.8.1")
    testImplementation(libs.androidx.work.testing)
    androidTestImplementation(libs.androidx.junit)
    androidTestImplementation(libs.androidx.espresso.core)
    androidTestImplementation(platform(libs.androidx.compose.bom))
    androidTestImplementation(libs.androidx.compose.ui.test.junit4)

    // Herramientas de desarrollo
    debugImplementation(libs.androidx.compose.ui.tooling)
    debugImplementation(libs.androidx.compose.ui.test.manifest)
}
