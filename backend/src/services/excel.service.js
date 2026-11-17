const XLSX = require("xlsx");

function leerLibro(origen) {
    if (typeof origen === "string") {
        return XLSX.readFile(origen, { cellDates: true });
    }
    return XLSX.read(origen, {
        type: "buffer",
        cellDates: true
    });
}

// Normaliza texto para comparaciones de encabezados y valores de dominio
function normalizarTexto(valor) {
    if (valor === null || valor === undefined) {
        return "";
    }
    return String(valor)
        .normalize("NFD")
        .replace(/[\u0300-\u036f]/g, "")
        .trim()
        .replace(/\s+/g, " ")
        .toUpperCase();
}

// Busca una columna en la lista de encabezados ignorando tildes y mayúsculas
function buscarColumna(encabezados, posiblesNombres) {
    const normalizados = encabezados.map(normalizarTexto);

    for (const nombre of posiblesNombres) {
        const indice = normalizados.indexOf(normalizarTexto(nombre));
        if (indice !== -1) {
            return encabezados[indice];
        }
    }
    return null;
}

// Catálogo de columnas por tipo de archivo
const COLUMNAS_POR_TIPO = {
    CORTE: {
        cuenta: ["CUENTA_CONTRATO", "CUENTA CONTRATO"],
        aviso: ["AVISO", "NUMERO AVISO", "N° AVISO"],
        fecha: ["FECHA", "DIA"],
        hora: ["HORA"],
        accion: ["ACCION", "ACCIÓN", "RESPUESTA"],
        cuadrilla: ["CUADRILLA"],
        direccion: ["DIRECCION", "DIRECCIÓN"],
        localidad: ["COMUNA", "LOCALIDAD"],
        medidor: ["MEDIDOR"],
        plataforma: ["ESTADO_PLATAFORMA", "ESTADO PLATAFORMA"],
        respuesta: ["ESTADO_RESPUESTA", "ESTADO RESPUESTA"]
    },
    REPOSICION: {
        cuenta: ["CUENTA_CONTRATO", "CUENTA CONTRATO"],
        aviso: ["AVISO", "NUMERO AVISO", "N° AVISO"],
        fecha: ["FECHA", "DIA"],
        hora: ["HORA"],
        accion: ["ACCION", "ACCIÓN", "RESPUESTA"],
        cuadrilla: ["CUADRILLA"],
        direccion: ["DIRECCION", "DIRECCIÓN"],
        localidad: ["COMUNA", "LOCALIDAD"],
        medidor: ["MEDIDOR"],
        plataforma: ["ESTADO_PLATAFORMA", "ESTADO PLATAFORMA"],
        respuesta: ["ESTADO_RESPUESTA", "ESTADO RESPUESTA"]
    },
    LECTURA: {
        cuenta: ["ID SERVICIO", "CUENTA CONTRATO", "CUENTA_CONTRATO"],
        aviso: ["ID SERVICIO", "CUENTA CONTRATO", "AVISO"],
        fecha: ["FECHA LECTURA", "FECHA", "DIA"],
        hora: ["HORA LECTURA", "HORA"],
        accion: ["CLAVE LECT.", "CLAVE LECTURA", "ACCION"],
        codLector: ["COD LECTOR", "COD_LECTOR"],
        nombreLector: ["NOMBRE LECTOR", "NOMBRE_LECTOR"],
        direccion: ["DIRECCION", "DIRECCIÓN"],
        localidad: ["LOCALIDAD", "COMUNA"],
        medidor: ["MEDIDOR"],
        coordenadaX: ["COORDENADA X", "COORDENADAS X", "LONGITUD", "LONGITUDE"],
        coordenadaY: ["COORDENADA Y", "COORDENADAS Y", "LATITUD", "LATITUDE"],
        observacion: ["CLAVE OBS.", "OBSERVACION"]
    }
};

const REGLAS = {
    CORTE: {
        COMPLETADO: [
            "DESCONEXION REALIZADA CON CAJA",
            "DESCONEXION REALIZADA CON SELLO"
        ],
        FALLIDO: [
            "CASA CERRADA",
            "MEDIDOR OTRA COMPANIA",
            "NO PERMITE ACCESO",
            "SIN ACCESO"
        ]
    },
    REPOSICION: {
        COMPLETADO: [
            "CONEXION REALIZADA",
            "CONEXION REALIZADA PAGO EN TERRENO"
        ],
        FALLIDO: [
            "SIN ACCESO",
            "SIN MEDIDOR"
        ]
    }
};

const ESTADOS_PENDIENTES = [
    "ASIGNADO",
    "EN PLANIFICACION",
    "EN RUTA"
];

// Clasificación de estados conforme a Reglas de Negocio (Regla 2)
function clasificar(tipo, accion, plataforma) {
    const accionNorm = normalizarTexto(accion);
    const estadoNorm = normalizarTexto(plataforma);

    if (tipo === "LECTURA") {
        return accionNorm ? "COMPLETADO" : "PENDIENTE";
    }

    if (!accionNorm) {
        return "PENDIENTE";
    }

    const reglas = REGLAS[tipo];
    if (reglas) {
        if (reglas.COMPLETADO.includes(accionNorm)) {
            return "COMPLETADO";
        }
        if (reglas.FALLIDO.includes(accionNorm)) {
            return "FALLIDO";
        }
    }

    if (ESTADOS_PENDIENTES.includes(estadoNorm)) {
        return "PENDIENTE";
    }

    return "POR_REVISAR";
}

function convertirFecha(valor) {
    if (valor instanceof Date && !isNaN(valor)) {
        return valor.toISOString().slice(0, 10);
    }

    if (typeof valor === "number") {
        const fecha = XLSX.SSF.parse_date_code(valor);
        if (!fecha) return null;
        return [
            fecha.y,
            String(fecha.m).padStart(2, "0"),
            String(fecha.d).padStart(2, "0")
        ].join("-");
    }

    if (typeof valor === "string") {
        const texto = valor.trim();

        // Formato YYYY-MM-DD
        const iso = texto.match(/^(\d{4})-(\d{1,2})-(\d{1,2})$/);
        if (iso) {
            return `${iso[1]}-${iso[2].padStart(2, "0")}-${iso[3].padStart(2, "0")}`;
        }

        // Formato DD/MM/YYYY o DD-MM-YYYY
        const local = texto.match(/^(\d{1,2})[/-](\d{1,2})[/-](\d{4})$/);
        if (local) {
            return `${local[3]}-${local[2].padStart(2, "0")}-${local[1].padStart(2, "0")}`;
        }
    }

    return null;
}

function convertirHora(valor) {
    if (valor === null || valor === undefined || valor === "") {
        return null;
    }

    if (typeof valor === "number") {
        const segundos = Math.round(valor * 86400);
        const horas = Math.floor(segundos / 3600) % 24;
        const minutos = Math.floor((segundos % 3600) / 60);
        const seg = segundos % 60;

        return [
            String(horas).padStart(2, "0"),
            String(minutos).padStart(2, "0"),
            String(seg).padStart(2, "0")
        ].join(":");
    }

    const texto = String(valor).trim();
    const match = texto.match(/^(\d{1,2}):(\d{2})(?::(\d{2}))?$/);
    if (!match) return null;

    return [
        match[1].padStart(2, "0"),
        match[2],
        match[3] || "00"
    ].join(":");
}

/**
 * Pipeline Unificado de Ingestión de Planillas Excel.
 * Procesa indistintamente LECTURA, CORTE y REPOSICION garantizando validación de tipos,
 * conversión uniforme de fechas/horas y una estructura de resumen simétrica.
 *
 * @param {string|Buffer} origen - Ruta de archivo o Buffer
 * @param {string} tipo - 'LECTURA' | 'CORTE' | 'REPOSICION'
 * @returns {Object} { hoja, resumen, registros, columnas_detectadas }
 */
function procesarExcel(origen, tipo = "LECTURA") {
    tipo = String(tipo || "LECTURA").trim().toUpperCase();

    if (!["LECTURA", "CORTE", "REPOSICION"].includes(tipo)) {
        throw new Error("El tipo debe ser CORTE, REPOSICION o LECTURA");
    }

    // 1. Cargar libro y hoja
    const libro = leerLibro(origen);
    const nombreHoja = libro.SheetNames[0];
    if (!nombreHoja) {
        throw new Error("El Excel no contiene hojas");
    }

    const hoja = libro.Sheets[nombreHoja];
    const filas = XLSX.utils.sheet_to_json(hoja, {
        defval: "",
        raw: true
    });

    if (filas.length === 0) {
        throw new Error("La primera hoja no contiene registros");
    }

    // 2. Mapear columnas según el esquema del tipo
    const encabezados = Object.keys(filas[0]);
    const catalogo = COLUMNAS_POR_TIPO[tipo];
    const columnas = {};

    for (const [campo, nombres] of Object.entries(catalogo)) {
        columnas[campo] = buscarColumna(encabezados, nombres);
    }

    // Manejar múltiples columnas DIRECCION si existen
    const columnasDireccion = encabezados.filter(
        h => normalizarTexto(h) === "DIRECCION"
    );

    // 3. Validar columnas obligatorias
    if (tipo === "LECTURA") {
        if (!columnas.cuenta) {
            throw new Error(
                "El archivo no es compatible con LECTURA: falta la columna 'Id Servicio' o 'Cuenta Contrato'."
            );
        }
    } else {
        const obligatorias = ["aviso", "accion", "cuadrilla"];
        const faltantes = obligatorias.filter(c => !columnas[c]);
        if (faltantes.length > 0) {
            throw new Error(
                `El archivo no es compatible con ${tipo}: faltan las columnas obligatorias ${faltantes.join(", ")}.`
            );
        }

        // Comprobación de seguridad cruzada (evitar cargar un corte como reposición o viceversa)
        const tipoAlternativo = tipo === "CORTE" ? "REPOSICION" : "CORTE";
        const accionesTipo = new Set(Object.values(REGLAS[tipo]).flat().map(normalizarTexto));
        const accionesAlternativas = new Set(Object.values(REGLAS[tipoAlternativo]).flat().map(normalizarTexto));
        const accionesArchivo = filas
            .map(f => normalizarTexto(f[columnas.accion]))
            .filter(Boolean);

        if (
            accionesArchivo.length > 0 &&
            accionesArchivo.every(a => accionesAlternativas.has(a) && !accionesTipo.has(a))
        ) {
            throw new Error(`El archivo parece corresponder a ${tipoAlternativo}, pero se seleccionó ${tipo}.`);
        }
    }

    // 4. Transformar y normalizar cada fila
    const registros = filas.map((fila, indice) => {
        const obtener = campo => {
            const col = columnas[campo];
            return col !== null && col !== undefined ? fila[col] : "";
        };

        const errores = [];

        // Identificadores
        const cuentaContrato = String(obtener("cuenta")).trim() || null;
        let aviso = String(obtener("aviso")).trim();
        if (!aviso && tipo === "LECTURA" && cuentaContrato) {
            aviso = cuentaContrato;
        }

        if (!aviso) {
            errores.push("Aviso / Id Servicio vacío");
        }

        // Fechas y horas (unificadas con validación para todos los tipos)
        const fechaOriginal = obtener("fecha");
        const horaOriginal = obtener("hora");
        const fecha = fechaOriginal === "" ? null : convertirFecha(fechaOriginal);
        const hora = horaOriginal === "" ? null : convertirHora(horaOriginal);

        if (fechaOriginal !== "" && !fecha) {
            errores.push("Fecha inválida");
        }
        if (horaOriginal !== "" && !hora) {
            errores.push("Hora inválida");
        }

        // Dirección (multicolumna o unificada)
        let direccion = String(obtener("direccion") ?? "").trim() || null;
        if (!direccion && columnasDireccion.length > 0) {
            direccion = columnasDireccion
                .map(col => String(fila[col] ?? "").trim())
                .find(Boolean) || null;
        }

        const localidad = String(obtener("localidad") ?? "").trim() || null;
        const medidor = String(obtener("medidor") ?? "").trim() || null;
        const accion = String(obtener("accion") ?? "").trim();
        const plataforma = String(obtener("plataforma") ?? "").trim() || (tipo === "LECTURA" ? "Atendido" : null);
        const respuesta = String(obtener("respuesta") ?? "").trim() || (tipo === "LECTURA" ? "Completado" : null);

        // Personal
        const cuadrilla = tipo !== "LECTURA" ? String(obtener("cuadrilla") ?? "").trim() : null;
        const codLector = tipo === "LECTURA" ? String(obtener("codLector") ?? "").trim() : null;
        const nombreLector = tipo === "LECTURA" ? String(obtener("nombreLector") ?? "").trim() : null;

        if (tipo !== "LECTURA" && !cuadrilla) {
            errores.push("Cuadrilla vacía");
        }

        const resultado = clasificar(tipo, accion, plataforma);

        return {
            fila: indice + 2,
            cuenta_contrato: cuentaContrato,
            aviso,
            fecha,
            hora,
            tipo,
            accion,
            cuadrilla,
            cod_lector: codLector,
            nombre_lector: nombreLector,
            direccion,
            localidad,
            medidor,
            coordenada_x: String(obtener("coordenadaX") ?? "").trim() || null,
            coordenada_y: String(obtener("coordenadaY") ?? "").trim() || null,
            observacion: String(obtener("observacion") ?? "").trim() || null,
            estado_plataforma: plataforma,
            estado_respuesta: respuesta,
            resultado,
            errores
        };
    });

    // 5. Resumen unificado e invariante con soporte para todos los nombres esperados por Angular
    const total = registros.length;
    const conErrores = registros.filter(r => r.errores.length > 0).length;
    const completados = registros.filter(r => r.resultado === "COMPLETADO").length;
    const fallidos = registros.filter(r => r.resultado === "FALLIDO").length;
    const pendientes = registros.filter(r => r.resultado === "PENDIENTE").length;
    const porRevisar = registros.filter(r => r.resultado === "POR_REVISAR").length;
    const validos = total - conErrores;

    const resumen = {
        total,
        total_filas: total,
        procesados: validos,
        registros_validos: validos,
        registros_error: conErrores,
        con_errores: conErrores,
        errores: conErrores,
        omitidos: conErrores,
        completados,
        fallidos,
        pendientes,
        por_revisar: porRevisar
    };

    return {
        hoja: nombreHoja,
        columnas_detectadas: columnas,
        resumen,
        registros
    };
}

const COLUMNAS_CIERRE = [
    "TIPO_ORDEN",
    "AVISO",
    "CUENTA_CONTRATO",
    "DIRECCION",
    "COMUNA",
    "FECHA_EJECUCION",
    "HORA_EJECUCION",
    "CUADRILLA",
    "LIDER_CUADRILLA",
    "MEDIDOR",
    "LECTURA_TERRENO",
    "NUMERO_SELLO",
    "ESTADO_FINAL",
    "ACCION_EJECUTADA",
    "CODIGO_FALLO",
    "DESCRIPCION_FALLO",
    "OBSERVACIONES",
    "LATITUD_GPS",
    "LONGITUD_GPS",
    "EVIDENCIA_FOTOGRAFICA"
];

/**
 * Genera un Buffer binario Excel (.xlsx) con la planilla oficial de cierre diario.
 * Estructura normalizada con las columnas contractuales acordadas para la distribuidora.
 * Garantiza que SIEMPRE aparezcan las columnas canónicas completas, incluso con 0 registros.
 *
 * @param {Array<Object>} registros - Lista de trabajos con relaciones unidas
 * @param {Object} opciones - Metadatos de filtrado
 * @returns {Buffer} Buffer binario del archivo .xlsx
 */
function generarExcelCierre(registros = [], opciones = {}) {
    const filas = registros.map(t => ({
        "TIPO_ORDEN": t.tipo || "",
        "AVISO": t.aviso || "",
        "CUENTA_CONTRATO": t.cuenta_contrato || "",
        "DIRECCION": t.direccion || "",
        "COMUNA": t.localidad || "",
        "FECHA_EJECUCION": t.fecha || "",
        "HORA_EJECUCION": t.hora || "",
        "CUADRILLA": t.cuadrilla_nombre || t.cuadrilla_codigo || "SIN ASIGNAR",
        "LIDER_CUADRILLA": t.cuadrilla_lider_nombre || "N/A",
        "MEDIDOR": t.medidor || "",
        "LECTURA_TERRENO": t.lectura_medidor || "",
        "NUMERO_SELLO": t.numero_sello || "",
        "ESTADO_FINAL": t.resultado || "",
        "ACCION_EJECUTADA": t.accion || "",
        "CODIGO_FALLO": t.motivo_codigo || "",
        "DESCRIPCION_FALLO": t.motivo_descripcion || "",
        "OBSERVACIONES": t.observacion_fallo || "",
        "LATITUD_GPS": t.coordenada_y || "",
        "LONGITUD_GPS": t.coordenada_x || "",
        "EVIDENCIA_FOTOGRAFICA": t.evidencia_fotografica ? "SI" : "NO"
    }));

    const libro = XLSX.utils.book_new();

    // Si no hay registros para la fecha/filtros, generar fila indicativa respetando TODAS las columnas
    let dataSheet = filas;
    if (dataSheet.length === 0) {
        const filaVacia = {};
        for (const col of COLUMNAS_CIERRE) {
            filaVacia[col] = "";
        }
        filaVacia["AVISO"] = "SIN REGISTROS PARA LA FECHA/FILTRO SELECCIONADO";
        dataSheet = [filaVacia];
    }

    const hoja = XLSX.utils.json_to_sheet(dataSheet, { header: COLUMNAS_CIERRE });

    // Anchos visuales para una apertura limpia en Excel
    hoja["!cols"] = [
        { wch: 14 }, // TIPO_ORDEN
        { wch: 14 }, // AVISO
        { wch: 16 }, // CUENTA_CONTRATO
        { wch: 32 }, // DIRECCION
        { wch: 18 }, // COMUNA
        { wch: 16 }, // FECHA_EJECUCION
        { wch: 16 }, // HORA_EJECUCION
        { wch: 20 }, // CUADRILLA
        { wch: 22 }, // LIDER_CUADRILLA
        { wch: 16 }, // MEDIDOR
        { wch: 18 }, // LECTURA_TERRENO
        { wch: 16 }, // NUMERO_SELLO
        { wch: 16 }, // ESTADO_FINAL
        { wch: 34 }, // ACCION_EJECUTADA
        { wch: 18 }, // CODIGO_FALLO
        { wch: 35 }, // DESCRIPCION_FALLO
        { wch: 30 }, // OBSERVACIONES
        { wch: 16 }, // LATITUD_GPS
        { wch: 16 }, // LONGITUD_GPS
        { wch: 24 }  // EVIDENCIA_FOTOGRAFICA
    ];

    XLSX.utils.book_append_sheet(libro, hoja, "CIERRE_DIARIO");

    return XLSX.write(libro, {
        type: "buffer",
        bookType: "xlsx"
    });
}

module.exports = {
    procesarExcel,
    generarExcelCierre,
    normalizarTexto,
    clasificar,
    convertirFecha,
    convertirHora
};
