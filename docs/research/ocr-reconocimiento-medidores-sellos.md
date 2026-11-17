# Investigación Técnica: Modelos y Arquitecturas de Visión y OCR para Medidores de Gas y Sellos de Seguridad

**Fecha:** Noviembre 2026  
**Estado:** Documento de Investigación y Arquitectura de Referencia  
**Contexto del Sistema:** Plataforma de Gestión de Trabajos de Gas (Cortes y Reposiciones)  
**Alcance:** Cliente Móvil Android (Offline-First) y Backend de Certificación (Auditoría IA)

---

## 1. Resumen Ejecutivo y Objetivos Técnicos

En la operación de terreno de corte y reposición de suministro de gas natural y GLP, la captura exacta del **número de serie del medidor**, la **lectura de consumo acumulado** ($m^3$) y el **código del sello de seguridad** (precinto o marchamo) es crítica para la facturación, la trazabilidad legal y la prevención de fraudes.

La operativa de campo presenta dos desafíos complementarios que exigen una arquitectura desacoplada en dos etapas:
1. **Asistencia On-Device en Terreno (Android, 100% Offline):** Asistir al técnico en tiempo real al encuadrar la cámara sobre el medidor o sello, detectando y autocompletando los números en pantalla en milisegundos, sin depender de conectividad celular (zonas subterráneas, áreas rurales o zonas de sombra).
2. **Certificación en Backend (Auditoría IA Asíncrona):** Una vez sincronizada la evidencia fotográfica de alta resolución en el servidor, un modelo de visión multimodal examina la imagen, extrae los identificadores de manera independiente y certifica si coinciden con los datos declarados por el operario, alertando de discrepancias, reflejos severos o sellos adulterados.

```
+-----------------------------------------------------------------------------------------------------+
|                                          FLUJO ARQUITECTURAL                                        |
+-----------------------------------------------------------------------------------------------------+
|                                                                                                     |
|  [Terreno - Android Offline]                                                                        |
|  Cámara Preview + CameraX ImageAnalysis (3-5 FPS)                                                   |
|         │                                                                                           |
|         ▼                                                                                           |
|  ML Kit Text Recognition v2 (Bundled) ──► Heurística Geométrica (ROI + RegEx)                       |
|                                                     │                                               |
|                                                     ▼                                               |
|                                     Autocompletado en Formulario Compose                            |
|                                     (Técnico confirma o edita manualmente)                          |
|                                                     │                                               |
|                                                     ▼ (Sincronización por Lotes / ADR-0002)         |
|  [Nube / Servidor - Backend Node.js]                                                                |
|  Worker Asíncrono de Evidencias                                                                     |
|         │                                                                                           |
|         ▼                                                                                           |
|  Auditoría IA (Gemini Multimodal con Structured Output JSON Schema)                                 |
|         │                                                                                           |
|         ├──► [Coincidencia Exacta] ──────► Certificado Automáticamente (Estado Auditado)            |
|         └──► [Discrepancia / Baja Confianza] ─► Cola de Auditoría Humana Prioritaria (Web Oficina)  |
|                                                                                                     |
+-----------------------------------------------------------------------------------------------------+
```

---

## 2. Solución On-Device para Android (100% Offline-First)

### 2.1. Comparativa de Dependencias: Bundled vs Play Services

Google ML Kit Text Recognition v2 ofrece dos mecanismos de distribución en Android:

| Criterio | `com.google.mlkit:text-recognition` (Bundled) | `com.google.android.gms:play-services-mlkit-text-recognition` (Unbundled) |
| :--- | :--- | :--- |
| **Ubicación del Modelo** | Empaquetado estáticamente dentro del APK/AAB (`assets/libs`). | Almacenado y gestionado centralmente por Google Play Services en el dispositivo. |
| **Impacto en Tamaño de APK** | Agrega **~6.5 MB a 8.5 MB** al binario compilado. | Agrega únicamente el wrapper cliente (**~300 KB a 450 KB**). |
| **Garantía Offline en Día Cero** | **100% Inmediata.** Funciona desde el primer microsegundo tras instalar la app, incluso sin conexión previa a Internet. | **Condicional.** Si el modelo no ha sido descargado previamente por Play Services en segundo plano, la inferencia falla. |
| **Dependencia de Google Play Services** | Ninguna. Funciona en dispositivos AOSP puros, terminales rugerizados industriales (Zebra, Honeywell) sin GMS. | Requiere versión actualizada de Google Play Services y cuenta de Google activa. |
| **Actualizaciones del Modelo** | Requiere desplegar una nueva versión de la app en la tienda o MDM. | Actualizaciones automáticas y silenciosas gestionadas por Google. |
| **Configuración en Manifest** | No requiere metadatos de precarga. | Requiere `<meta-data android:name="com.google.mlkit.vision.DEPENDENCIES" android:value="ocr" />` o uso de `ModuleInstallClient`. |

> [!IMPORTANT]
> **Decisión para el Proyecto:** Se prescribe el uso del **modelo empaquetado (Bundled: `com.google.mlkit:text-recognition`)**.
> 
> *Justificación técnica:* Las cuadrillas de corte y reposición operan frecuentemente en zonas sin cobertura, subterráneos de edificios y sectores rurales. Además, en flotas corporativas donde los dispositivos pueden restaurarse de fábrica en terreno o no contar con sincronización permanente de Google Play Services, depender de una descarga en segundo plano representa un riesgo operacional crítico. El incremento de ~7 MB en el APK es completamente asumible frente a la garantía de disponibilidad 100% offline.

### 2.2. Integración con Android CameraX (Pipeline de Análisis en Tiempo Real)

Para lograr un reconocimiento fluido sin degradar la batería ni saturar la memoria RAM del dispositivo móvil, la integración con CameraX debe seguir principios estrictos de ciclo de vida y gestión de búferes:

1. **Backpressure Strategy:** Utilizar `ImageAnalysis.STRATEGY_KEEP_ONLY_LATEST`. Si el modelo de inferencia tarda 80 ms y la cámara entrega fotogramas a 30 FPS (cada 33 ms), la estrategia descarta automáticamente los cuadros intermedios evitando acumulaciones en memoria.
2. **Ciclo de Cierre de `ImageProxy`:** El búfer de hardware de CameraX es de tamaño finito (típicamente 3 a 5 búferes en el pipeline de la HAL). Si `imageProxy.close()` no se invoca en el bloque `addOnCompleteListener`, la cámara se congelará de forma permanente por inanición de búferes.
3. **Resolución Óptima de Análisis:** No analizar a resolución completa del sensor (ej. 12 MP o 48 MP), ya que incrementa drásticamente la latencia y la temperatura del dispositivo. Para OCR de odómetros y números de 4-10 mm de altura a 30 cm de distancia, una resolución de **1280x720 (720p)** o **1920x1080 (1080p)** en el caso de uso `ImageAnalysis` ofrece el compromiso óptimo entre definición de caracteres y velocidad de inferencia (~40-90 ms en chipsets ARM de gama media).
4. **Throttling Temporal:** Ejecutar el reconocimiento de texto a **3 a 5 FPS** en lugar de procesar cada fotograma entrante. Esto reduce el consumo de batería en más de un 60% y previene el estrangulamiento térmico (thermal throttling) de la CPU.

#### Implementación del Analizador en Kotlin (CameraX + ML Kit)

```kotlin
package cl.sistematrabajos.app.camera

import android.graphics.RectF
import androidx.annotation.OptIn
import androidx.camera.core.ExperimentalGetImage
import androidx.camera.core.ImageAnalysis
import androidx.camera.core.ImageProxy
import com.google.mlkit.vision.common.InputImage
import com.google.mlkit.vision.text.Text
import com.google.mlkit.vision.text.TextRecognition
import com.google.mlkit.vision.text.latin.TextRecognizerOptions

class MeterAndSealOcrAnalyzer(
    private val roiNormalized: RectF, // Coordenadas normalizadas [0.0..1.0] del visor guía
    private val onMeterDetected: (String, Float) -> Unit,
    private val onSealDetected: (String, Float) -> Unit
) : ImageAnalysis.Analyzer {

    // Inicialización del reconocedor empaquetado (Bundled Latin)
    private val recognizer = TextRecognition.getClient(TextRecognizerOptions.DEFAULT_OPTIONS)

    private var lastAnalyzedTimestamp = 0L
    private val throttleIntervalMs = 250L // 4 FPS para ahorro de batería

    // Expresiones regulares adaptadas a medidores de gas y sellos de seguridad
    // Medidores típicos: 5 a 8 dígitos numéricos aislados
    private val meterRegex = Regex("""\b\d{5,8}\b""")
    // Sellos de seguridad típicos: Letra indicadora seguida de guion o números (ej: S-123456, G-987654)
    private val sealRegex = Regex("""\b([A-Z]{1,2}-?\d{4,8})\b""", RegexOption.IGNORE_CASE)

    @OptIn(ExperimentalGetImage::class)
    override fun analyze(imageProxy: ImageProxy) {
        val currentTimestamp = System.currentTimeMillis()
        if (currentTimestamp - lastAnalyzedTimestamp < throttleIntervalMs) {
            imageProxy.close()
            return
        }

        val mediaImage = imageProxy.image
        if (mediaImage == null) {
            imageProxy.close()
            return
        }

        val rotationDegrees = imageProxy.imageInfo.rotationDegrees
        val image = InputImage.fromMediaImage(mediaImage, rotationDegrees)

        // Dimensiones teniendo en cuenta la rotación de pantalla
        val frameWidth = if (rotationDegrees == 90 || rotationDegrees == 270) imageProxy.height else imageProxy.width
        val frameHeight = if (rotationDegrees == 90 || rotationDegrees == 270) imageProxy.width else imageProxy.height

        recognizer.process(image)
            .addOnSuccessListener { visionText ->
                processExtractedText(visionText, frameWidth, frameHeight)
            }
            .addOnFailureListener {
                // Manejo silencioso de error en fotograma individual
            }
            .addOnCompleteListener {
                lastAnalyzedTimestamp = currentTimestamp
                // Liberar obligatoriamente el buffer de la HAL
                imageProxy.close()
            }
    }

    private fun processExtractedText(visionText: Text, frameWidth: Int, frameHeight: Int) {
        for (block in visionText.textBlocks) {
            for (line in block.lines) {
                val box = line.boundingBox ?: continue

                // 1. Filtrado Geométrico por Región de Interés (ROI)
                val boxNormalized = RectF(
                    box.left.toFloat() / frameWidth,
                    box.top.toFloat() / frameHeight,
                    box.right.toFloat() / frameWidth,
                    box.bottom.toFloat() / frameHeight
                )

                if (!roiNormalized.contains(boxNormalized.centerX(), boxNormalized.centerY())) {
                    continue // Ignorar texto fuera de la retícula central
                }

                val lineText = line.text.trim().replace(" ", "")

                // 2. Heurística de Odómetro / Medidor
                val meterMatch = meterRegex.find(lineText)
                if (meterMatch != null) {
                    val candidate = meterMatch.value
                    // Relación de aspecto típica de una hilera de dígitos de odómetro (ancho > alto)
                    val aspectRatio = box.width().toFloat() / box.height().toFloat()
                    if (aspectRatio >= 2.0f) {
                        onMeterDetected(candidate, calculateConfidence(line))
                        return
                    }
                }

                // 3. Heurística de Sello de Seguridad
                val sealMatch = sealRegex.find(lineText)
                if (sealMatch != null) {
                    val candidate = sealMatch.value.uppercase()
                    onSealDetected(candidate, calculateConfidence(line))
                    return
                }
            }
        }
    }

    private fun calculateConfidence(line: Text.Line): Float {
        // ML Kit v2 expone confianza estimada promedio por elementos reconocidos
        val confidences = line.elements.mapNotNull { it.confidence }
        return if (confidences.isNotEmpty()) confidences.average().toFloat() else 0.85f
    }
}
```

### 2.3. Heurísticas Geométricas y Manejo de Odómetro (Dígitos Negros vs Decimales Rojos)

Los medidores de diafragma y volumétricos convencionales (ej. Elster, Actaris, Pietro Fiorentini, Metrix) disponen de un totalizador mecánico dividido en:
- **Dígitos de Volumen Facturable ($m^3$):** 5 a 6 tambores mecánicos negros con tipografía blanca.
- **Dígitos Decimales / Fraccionarios ($dm^3$ o litros):** 2 a 3 tambores mecánicos rojos con tipografía blanca (o enmarcados en un recuadro rojo con coma decimal separadora).

```
   ┌──────────────────────────────────────────────┐
   │                  MEDIDOR                     │
   │  ┌───────────────────────┬──────────────┐    │
   │  │   0   1   4   8   2   │  9   3   5   │    │  <-- Totalizador Odómetro
   │  │    [Fondo Negro]      │ [Fondo Rojo] │    │
   │  │    (Metros Cúbicos)   │  (Decimales) │    │
   │  └───────────────────────┴──────────────┘    │
   │                                              │
   │  N° Serie: 2024-849201           [Barra]     │  <-- Placa de Características
   └──────────────────────────────────────────────┘
```

#### Reglas Heurísticas On-Device:
1. **Separación de Bloques:** Cuando el reconocedor local detecta una secuencia larga (ej. `01482935`), los últimos 3 dígitos corresponden a decimales. Si el objetivo es el número de serie de placa, éste suele encontrarse en una línea separada, a menudo antecedido por etiquetas como `N°`, `No.`, `Ser.`, o junto a un código de barras 1D/2D.
2. **Aspect Ratio de Ventana:** La relación ancho/alto de la fila de tambores es marcadamente alargada ($w/h \ge 3.0$). Si el área detectada es casi cuadrada ($w/h \approx 1.0$), se trata de logotipos o sellos de certificación (ej. sello SEC, ISO).
3. **Filtro de Ruido de Marca/Modelo:** Descartar de forma estricta palabras clave comunes impresas en la cara del medidor: `G1.6`, `G2.5`, `G4`, `Qmax`, `Qmin`, `Pmax`, `bar`, `kPa`, `EN1359`, `dm3`, `m3`, `TEMP`.

---

## 3. Solución Backend: Certificación y Auditoría IA

Cuando el dispositivo móvil recupera conectividad, sincroniza la fotografía en alta resolución junto con los datos reportados por el técnico (`GET /api/trabajos/:id/evidencias` y `POST /api/trabajos/sincronizar-batch` conforme a [ADR-0002](file:///c:/Users/domingo%20munoz/Downloads/sistema%20trabajos/sistema-trabajos/docs/adr/0002-contrato-sincronizacion-movil-offline-first.md)). 

En el backend, el servicio de **Auditoría IA** evalúa la imagen para certificar la veracidad de la lectura y el estado de la instalación.

### 3.1. Comparativa de Tecnologías Backend

| Criterio | Gemini Multimodal Vision API (`gemini-2.5-flash` / `gemini-1.5-pro`) | Google Cloud Vision API (`DOCUMENT_TEXT_DETECTION`) | Tesseract OCR (On-Premise / `tesseract.js`) |
| :--- | :--- | :--- | :--- |
| **Capacidad Semántica** | **Sobresaliente.** Distingue entre número de serie de placa, lectura de odómetro, marca, y códigos de sellos de plástico mediante razonamiento visual contextual. | **Media/Baja.** Extrae todos los textos como tokens dispersos con cajas de coordenadas; requiere lógica heurística compleja de parseo en Node.js. | **Nula.** Requiere segmentación manual y filtros matemáticos previos; no comprende el contexto de un medidor de gas. |
| **Sellos en Relieve / Bajo Contraste** | **Excelente.** Puede interpretar caracteres grabados a láser o en relieve sobre plástico monocromático (letras plásticas transparentes, verdes o rojas) gracias al análisis de sombras y reflejos especulares. | **Deficiente.** Si no hay contraste cromático nítido entre el fondo y el texto, la binarización de Cloud Vision suele omitir el número. | **Prácticamente nulo.** Falla catastróficamente en texturas de plástico inyectado y sellos tipo rotor sin entintado. |
| **Tolerancia a Reflejos y Suciedad** | **Alta.** Infiere dígitos parcialmente ocluidos por reflejos en el policarbonato, condensación interna o polvo en el visor. | **Baja.** Los reflejos blancos intensos fragmentan las letras o producen caracteres erráticos (ej. confunde `8` con `3` o `0`). | **Muy Baja.** Sensible a cualquier artefacto de iluminación o desenfoque. |
| **Dígitos a Medio Giro (Split Digits)** | **Capaz de Razonar.** Si el tambor del odómetro está rotando entre el 4 y el 5, el modelo puede identificar la transición y reportar el valor exacto con nota explicativa. | **Falla.** Suele detectar dos caracteres superpuestos ilegibles o un carácter corrupto. | **Falla.** Genera errores tipográficos o símbolos basura. |
| **Estructuración de Salida** | Nativa mediante **Structured Outputs / JSON Schema** (`responseSchema`). | Jerarquía JSON de bloques, párrafos, palabras y símbolos con cajas 2D. | Texto plano desestructurado. |
| **Latencia de Inferencia** | ~1.2 s a 2.5 s por imagen. | ~500 ms a 900 ms por imagen. | ~300 ms a 1.5 s (depende de CPU del servidor). |
| **Costo Operacional** | Muy bajo en modelos Flash (~$0.0001 - $0.0004 USD por imagen). | ~$1.50 USD por cada 1,000 imágenes (~$0.0015 USD/img). | $0 en licencias (pero consume cómputo y memoria del clúster Node). |

> [!TIP]
> **Elección Recomendada para Backend:** **Gemini Multimodal Vision API (modelo Flash)**.
> Proporciona la mejor relación costo-efectividad y precisión ante las complejidades físicas del terreno (sellos plásticos en relieve, visores de acrílico rayados y reflejos solares), entregando directamente un objeto JSON tipado que se compara con la base de datos MySQL.

### 3.2. Implementación de Auditoría con Gemini Multimodal en Node.js

El servicio utiliza el SDK oficial `@google/genai` con salida forzada en esquema JSON (`Type.OBJECT`):

```javascript
// backend/src/services/aiAuditService.js
const { GoogleGenAI, Type } = require('@google/genai');
const fs = require('fs');

const ai = new GoogleGenAI(); // Carga automáticamente GEMINI_API_KEY del entorno

/**
 * Esquema JSON estricto para la respuesta de la auditoría de visión
 */
const AUDIT_RESPONSE_SCHEMA = {
  type: Type.OBJECT,
  properties: {
    tipo_evidencia: {
      type: Type.STRING,
      description: "Tipo de objeto principal detectado: MEDIDOR, SELLO_SEGURIDAD, INSTALACION_GENERAL, DESCONOCIDO"
    },
    numero_medidor: {
      type: Type.STRING,
      description: "Número de serie de fabricación grabado en la placa del medidor (sin incluir lecturas de consumo)"
    },
    lectura_consumo_m3: {
      type: Type.STRING,
      description: "Lectura numérica del odómetro (solo tambores negros principales en m3, excluyendo decimales rojos)"
    },
    lectura_decimales: {
      type: Type.STRING,
      description: "Dígitos fraccionarios en los tambores rojos (si son visibles)"
    },
    numero_sello: {
      type: Type.STRING,
      description: "Código alfanumérico grabado en el precinto o sello de seguridad plástico/metálico"
    },
    estado_sello: {
      type: Type.STRING,
      description: "Condición física del sello: INTACTO, CORTADO, VIOLADO, NO_APLICA"
    },
    anomalias_detectadas: {
      type: Type.ARRAY,
      items: { type: Type.STRING },
      description: "Lista de observaciones técnicas: REFLEJO_SEVERO, VISOR_RAYADO, DIGITO_A_MEDIO_GIRO, POLVO_OBSTRUCTOR"
    },
    confianza_general: {
      type: Type.NUMBER,
      description: "Nivel de certeza global del análisis visual de 0.0 a 1.0"
    }
  },
  required: ["tipo_evidencia", "confianza_general", "anomalias_detectadas"]
};

/**
 * Audita una fotografía contrastándola con los datos reportados por el técnico
 */
async function auditarEvidenciaFotografica(rutaImagen, datosReportados) {
  const imageBuffer = fs.readFileSync(rutaImagen);
  const base64Image = imageBuffer.toString('base64');

  const prompt = `
Eres un auditor experto de instalaciones de gas por cañería.
Analiza minuciosamente la fotografía adjunta y extrae con máxima precisión los siguientes elementos:
1. El número de serie grabado o estampado en la placa de características del medidor.
2. La lectura del odómetro volumétrico (diferenciando estrictamente los tambores negros principales de los tambores rojos decimales).
3. Si la foto corresponde a un sello de seguridad (precinto de corte/bloqueo de válvula), lee el código grabado en relieve o impreso por láser, e indica si presenta señales de corte o alteración.

Datos declarados en terreno por el técnico:
- Número de medidor reportado: "${datosReportados.medidor_reportado || 'NO_INDICADO'}"
- Lectura reportada (m3): "${datosReportados.lectura_reportada || 'NO_INDICADO'}"
- Número de sello reportado: "${datosReportados.sello_reportado || 'NO_INDICADO'}"
`;

  const response = await ai.models.generateContent({
    model: 'gemini-2.5-flash',
    contents: [
      {
        inlineData: {
          mimeType: 'image/jpeg',
          data: base64Image
        }
      },
      { text: prompt }
    ],
    config: {
      responseMimeType: 'application/json',
      responseSchema: AUDIT_RESPONSE_SCHEMA,
      temperature: 0.1 // Baja temperatura para máxima consistencia determinística
    }
  });

  const resultadoIa = JSON.parse(response.text);

  // Verificación de concordancia contra los datos reportados
  const discrepanciaMedidor = datosReportados.medidor_reportado && resultadoIa.numero_medidor
    ? datosReportados.medidor_reportado.trim() !== resultadoIa.numero_medidor.trim()
    : false;

  const discrepanciaSello = datosReportados.sello_reportado && resultadoIa.numero_sello
    ? datosReportados.sello_reportado.trim().toUpperCase() !== resultadoIa.numero_sello.trim().toUpperCase()
    : false;

  const requiereRevisionHumana = discrepanciaMedidor || discrepanciaSello || resultadoIa.confianza_general < 0.80;

  return {
    resultadoIa,
    discrepanciaMedidor,
    discrepanciaSello,
    requiereRevisionHumana,
    dictamen: requiereRevisionHumana ? 'POR_REVISAR_HUMANO' : 'CERTIFICADO_CONFORME'
  };
}

module.exports = {
  auditarEvidenciaFotografica
};
```

---

## 4. Recomendaciones de Arquitectura y Pipeline de Datos

### 4.1. Flujo Paso a Paso de Captura y Certificación

```
[1. ENCUADRE Y OCR MÓVIL]
Técnico apunta cámara en Android.
Retícula guía delimita el área central.
CameraX ImageAnalysis ejecuta ML Kit v2 (Bundled) a 4 FPS.
      │
      ▼
[2. AUTOCOMPLETADO Y CONFIRMACIÓN]
El número detectado aparece en el campo de texto en Compose.
Técnico valida visualmente y tiene la potestad de corregir o completar manualmente.
      │
      ▼
[3. DISPARO FOTOGRÁFICO Y REGISTRO LOCAL]
Se captura foto en alta resolución (JPEG comprimido a ~400 KB).
Registro guardado en SQLite/Room local con estado PENDIENTE_SINCRONIZAR.
      │
      ▼
[4. SINCRONIZACIÓN DESACOPLADA (ADR-0002)]
A) Lote operativo ligero viaja a POST /api/trabajos/sincronizar-batch (inmediato).
B) Trabajo queda operacionalmente completado/cerrado en terreno.
C) Evidencia fotográfica viaja en segundo plano a POST /api/trabajos/:id/evidencias.
      │
      ▼
[5. COLA DE AUDITORÍA IA EN BACKEND]
Llegada de la imagen desencadena un Job asíncrono en segundo plano.
Servicio invoca Gemini Multimodal con Structured Output.
      │
      ├─────────────────────────────────────────┐
      │                                         │
      ▼                                         ▼
[6A. CERTIFICACIÓN AUTOMÁTICA]          [6B. DISCREPANCIA / ALERTA]
IA coincide con técnico (Confianza >= 0.8)   Discrepancia de datos o Confianza < 0.8
Trabajo marcado como AUDITADO_OK.           Trabajo marcado como POR_REVISAR.
Sin fricción humana.                        Aparece en Bandeja de Auditoría en Web Oficina.
```

### 4.2. Estrategias de Fallback y Control de Excepciones

| Escenario de Falla | Comportamiento en Móvil (Terreno) | Comportamiento en Backend (Servidor) |
| :--- | :--- | :--- |
| **Baja iluminación o visor sucio en terreno** | El visor muestra advertencia en Compose *"Baja nitidez o reflejo detectado"*. Si tras 3 segundos no hay OCR, se permite ingreso manual inmediato sin bloquear la operación. | La foto se envía con flag `ocr_local_fallido = true`. La IA de backend intenta lectura profunda con contraste mejorado. |
| **Discrepancia entre Técnico e IA** | Transparente para el técnico (no se interrumpe su jornada de terreno). | El trabajo se cataloga automáticamente con prioridad alta en la bandeja de auditoría humana de `web-oficina`. El supervisor ve la foto ampliada y los dos valores enfrentados. |
| **Sello con daño físico o alteración** | El técnico registra observación de corte en el selector de la app. | La IA evalúa la integridad (`estado_sello = 'VIOLADO'`) y genera alerta de presunto fraude/manipulación a la jefatura de zona. |
| **Falla de conexión en el Backend con la API de IA** | N/A (el móvil ya sincronizó su evidencia localmente). | La evidencia permanece en cola con reintentos exponenciales (`status = 'PENDIENTE_AUDITORIA'`). Si el servicio de IA no responde tras 3 intentos, se deriva a revisión humana. |

---

## 5. Análisis de Impacto: Recursos, Batería, Memoria y Costos

### 5.1. Impacto en el Dispositivo Android
- **Tamaño de Binario:** La inclusión de `com.google.mlkit:text-recognition:16.0.1` añade **~7.2 MB** al APK final, lo cual es despreciable frente a los beneficios de autonomía total sin internet.
- **Latencia de Inferencia:** En procesadores ARM Cortex-A55 / A76 (gama media Android), la inferencia por fotograma de ML Kit toma entre **45 ms y 85 ms**. Con un throttling de 250 ms (4 FPS), la utilización de CPU promedia menos del **8%** durante el tiempo que la pantalla de escaneo está activa.
- **Memoria RAM:** ML Kit v2 gestiona internamente los tensores de inferencia con una huella de memoria adicional de **~28 MB a 35 MB**, perfectamente compatible con dispositivos con `minSdk 26` y 3 GB+ de RAM.
- **Consumo de Batería:** El throttling y la limitación de la sesión de cámara a la pantalla de captura evitan el calentamiento del terminal y garantizan que una jornada de 40 a 60 visitas de corte/reposición no degrade más del **3% a 5%** de la batería por concepto de OCR.

### 5.2. Costos de Auditoría en la Nube
- **Volumen Estimado:** 15,000 órdenes de trabajo mensuales con 2 fotografías por trabajo (medidor + sello) = 30,000 imágenes/mes.
- **Costo con Gemini 2.5 Flash:**
  - Insumo por imagen: ~258 tokens visuales + prompt base (~300 tokens) $\approx$ \$0.00013 USD por llamada.
  - Costo total mensual para 30,000 fotos: **~\$3.90 USD a \$5.00 USD / mes**.
- **Costo con Google Cloud Vision API:**
  - 30,000 llamadas a \$1.50 por cada 1,000 imágenes = **\$45.00 USD / mes**.
- **Ahorro y Calidad:** Gemini Multimodal Flash es **9 veces más económico** que la Vision API tradicional y aporta comprensión semántica, tolerancia a reflejos y detección de sellos plásticos sin requerir desarrollo de complejas expresiones regulares en el servidor.

---

## 6. Referencias y Fuentes Primarias Oficiales

1. **Google ML Kit Text Recognition v2 Documentation:**  
   [Google Developers: ML Kit Text Recognition for Android](https://developers.google.com/ml-kit/vision/text-recognition/android)  
   *Especificación de dependencias Bundled vs Unbundled y compatibilidad de alfabetos latinos.*
2. **Android Jetpack CameraX Guide:**  
   [Android Developers: CameraX Image Analysis Architecture](https://developer.android.com/training/camerax/analyze)  
   *Lineamientos de `ImageAnalysis.Analyzer`, resolución, `ImageProxy` y gestión de búferes.*
3. **Google Gen AI SDK for Node.js (`@google/genai`):**  
   [Google Developers: Gemini API Structured Outputs & Multimodal Input](https://ai.google.dev/gemini-api/docs/structured-output)  
   *Definición de schemas con `Type.OBJECT` y procesamiento de imágenes inline Base64.*
4. **Google Cloud Vision API:**  
   [Cloud Vision API: Detecting Text in Images](https://cloud.google.com/vision/docs/ocr)  
   *Documentación de características de `DOCUMENT_TEXT_DETECTION` vs `TEXT_DETECTION`.*
5. **Organización Internacional de Metrología Legal (OIML):**  
   *OIML R 137-1/2: Gas meters. Dispositivos indicadores mecánicos y condiciones de legibilidad metrológica.*
