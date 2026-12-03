const XLSX = require("xlsx");
const { readFileSync, statSync } = require("node:fs");
const { PlanillaInvalida, validarContenedor, MAX_ARCHIVO, MAX_FILAS, MAX_COLUMNAS, MAX_CELDAS } = require("./planilla-limites");

function leerPrimeraHoja(origen) {
    if (typeof origen === "string" && statSync(origen).size > MAX_ARCHIVO) {
        throw new PlanillaInvalida("La planilla supera 25 MiB");
    }
    const datos = typeof origen === "string" ? readFileSync(origen) : Buffer.from(origen);
    validarContenedor(datos);
    const libro = XLSX.read(datos, { type: "buffer", cellDates: true, sheets: 0, sheetRows: MAX_FILAS + 2 });
    const nombreHoja = libro.SheetNames[0];
    const hoja = libro.Sheets[nombreHoja];
    if (!hoja?.["!ref"]) throw new PlanillaInvalida("La primera hoja no contiene registros");
    const { s, e } = XLSX.utils.decode_range(hoja["!fullref"] || hoja["!ref"]);
    const filas = e.r - s.r + 1;
    const columnas = e.c - s.c + 1;
    if (filas > MAX_FILAS + 1 || columnas > MAX_COLUMNAS || filas * columnas > MAX_CELDAS) {
        throw new PlanillaInvalida("La primera hoja supera el límite de filas, columnas o celdas");
    }
    return { nombreHoja, hoja };
}

// Normaliza encabezados, acciones y estados para compararlos.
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

// Busca una columna aunque el encabezado tenga diferencias
// de mayúsculas, espacios o tildes.
function buscarColumna(encabezados, posiblesNombres) {
    const normalizados = encabezados.map(normalizarTexto);

    for (const nombre of posiblesNombres) {
        const indice = normalizados.indexOf(
            normalizarTexto(nombre)
        );

        if (indice !== -1) {
            return encabezados[indice];
        }
    }

    return null;
}

const COLUMNAS = {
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
    },
    LECTURA: {
        COMPLETADO: [
            "LECTURA EFECTIVA"
        ],
        FALLIDO: [
            "CASA CERRADA",
            "SIN ACCESO",
            "MEDIDOR ILEGIBLE",
            "SIN MEDIDOR",
            "OBSTACULO / PELIGRO"
        ]
    }
};

const ESTADOS_PENDIENTES = [
    "ASIGNADO",
    "EN PLANIFICACION",
    "EN RUTA"
];

function clasificar(tipo, accion, plataforma) {
    const accionNorm = normalizarTexto(accion);
    const estadoNorm = normalizarTexto(plataforma);

    if (!accionNorm) {
        return "PENDIENTE";
    }

    const reglas = REGLAS[tipo];

    if (reglas.COMPLETADO.includes(accionNorm)) {
        return "COMPLETADO";
    }

    if (reglas.FALLIDO.includes(accionNorm)) {
        return "FALLIDO";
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

function obtenerPeriodoYYYYMM(fechaNormalizada) {
    if (fechaNormalizada && /^\d{4}-\d{2}-\d{2}$/.test(fechaNormalizada)) {
        return `${fechaNormalizada.slice(0, 4)}${fechaNormalizada.slice(5, 7)}`;
    }
    const ahora = new Date();
    const anio = String(ahora.getFullYear());
    const mes = String(ahora.getMonth() + 1).padStart(2, "0");
    return `${anio}${mes}`;
}

function procesarExcelLecturas(origen, tipo) {
    const { nombreHoja, hoja } = leerPrimeraHoja(origen);
    const filas = XLSX.utils.sheet_to_json(hoja, {
        defval: "",
        raw: false
    });

    if (filas.length === 0) {
        throw new PlanillaInvalida("La primera hoja no contiene registros");
    }

    const encabezados = Object.keys(filas[0]);
    const columnasDireccion = encabezados.filter(
        encabezado => normalizarTexto(encabezado) === "DIRECCION"
    );
    const columnas = {
        aviso: buscarColumna(encabezados, ["Aviso", "Numero Aviso", "N° Aviso", "Folio"]),
        codLector: buscarColumna(encabezados, ["Cod Lector"]),
        nombreLector: buscarColumna(encabezados, ["Nombre Lector"]),
        servicio: buscarColumna(encabezados, ["Id Servicio", "Cuenta Contrato"]),
        medidor: buscarColumna(encabezados, ["Medidor"]),
        localidad: buscarColumna(encabezados, ["Localidad"]),
        coordenadaX: buscarColumna(encabezados, [
            "Coordenada X",
            "Coordenadas X",
            "Longitud",
            "Longitude"
        ]),
        coordenadaY: buscarColumna(encabezados, [
            "Coordenada Y",
            "Coordenadas Y",
            "Latitud",
            "Latitude"
        ]),
        fecha: buscarColumna(encabezados, ["Fecha Lectura"]),
        hora: buscarColumna(encabezados, ["Hora Lectura"]),
        claveLectura: buscarColumna(encabezados, ["Clave Lect."]),
        claveObs: buscarColumna(encabezados, ["Clave Obs."]),
        plataforma: buscarColumna(encabezados, ["ESTADO_PLATAFORMA", "ESTADO PLATAFORMA", "ESTADO"])
    };

    if (!columnas.servicio) {
        throw new PlanillaInvalida(
            "El archivo no es compatible con LECTURA: falta la columna 'Id Servicio' o 'Cuenta Contrato'."
        );
    }

    const obtener = (fila, campo) => {
        const columna = columnas[campo];
        return columna ? String(fila[columna] ?? "").trim() : "";
    };
    const resumen = {
        total_filas: filas.length,
        procesados: 0,
        errores: 0,
        completados: 0,
        fallidos: 0,
        pendientes: 0,
        por_revisar: 0
    };

    const registros = filas.map((fila, indice) => {
        const errores = [];
        const idServicio = obtener(fila, "servicio");

        if (!idServicio) {
            errores.push(`Fila ${indice + 2}: Falta 'Id Servicio'`);
            resumen.errores += 1;
        } else {
            resumen.procesados += 1;
        }

        const claveLectura = obtener(fila, "claveLectura");
        const plataforma = obtener(fila, "plataforma");
        const fechaBruta = obtener(fila, "fecha");
        const fechaNormalizada = fechaBruta ? convertirFecha(fechaBruta) : null;
        const horaBruta = obtener(fila, "hora");
        const horaNormalizada = horaBruta ? convertirHora(horaBruta) : null;

        const folio = obtener(fila, "aviso");
        const periodo = obtenerPeriodoYYYYMM(fechaNormalizada);
        const aviso = folio || (idServicio ? `${idServicio}-${periodo}` : "");

        const resultado = clasificar(tipo, claveLectura, plataforma);
        if (resultado === "COMPLETADO") resumen.completados += 1;
        else if (resultado === "FALLIDO") resumen.fallidos += 1;
        else if (resultado === "PENDIENTE") resumen.pendientes += 1;
        else if (resultado === "POR_REVISAR") resumen.por_revisar += 1;

        const estadoPlataforma = plataforma || (resultado === "PENDIENTE" ? "ASIGNADO" : "Atendido");
        const estadoRespuesta = resultado === "PENDIENTE" ? "Pendiente" : "Completado";

        return {
            fila: indice + 2,
            cod_lector: obtener(fila, "codLector"),
            nombre_lector: obtener(fila, "nombreLector"),
            cuenta_contrato: idServicio,
            aviso,
            medidor: obtener(fila, "medidor"),
            direccion: columnasDireccion
                .map(columna => String(fila[columna] ?? "").trim())
                .find(Boolean) || "",
            localidad: obtener(fila, "localidad"),
            coordenada_x: obtener(fila, "coordenadaX") || null,
            coordenada_y: obtener(fila, "coordenadaY") || null,
            fecha: fechaNormalizada || fechaBruta || null,
            hora: horaNormalizada || horaBruta || null,
            accion: claveLectura,
            observacion: obtener(fila, "claveObs") || null,
            tipo,
            estado_plataforma: estadoPlataforma,
            estado_respuesta: estadoRespuesta,
            resultado,
            errores
        };
    });

    return {
        hoja: nombreHoja,
        resumen,
        registros
    };
}

function procesarExcel(origen, tipo = "LECTURA") {
    tipo = String(tipo || "LECTURA").trim().toUpperCase();

    if (tipo === "LECTURA") {
        return procesarExcelLecturas(origen, tipo);
    }

    if (!["CORTE", "REPOSICION"].includes(tipo)) {
        throw new PlanillaInvalida("El tipo debe ser CORTE o REPOSICION");
    }

    const { nombreHoja, hoja } = leerPrimeraHoja(origen);

    const filas = XLSX.utils.sheet_to_json(hoja, {
        defval: "",
        raw: true
    });

    if (filas.length === 0) {
        throw new PlanillaInvalida("La primera hoja no contiene registros");
    }

    const encabezados = Object.keys(filas[0]);

    const columnas = {};

    for (const [campo, nombres] of Object.entries(COLUMNAS)) {
        columnas[campo] = buscarColumna(encabezados, nombres);
    }

    const obligatorias = ["aviso", "accion", "cuadrilla"];

    const faltantes = obligatorias.filter(
        campo => !columnas[campo]
    );

    if (faltantes.length > 0) {
        throw new PlanillaInvalida(
            `El archivo no es compatible con ${tipo}: faltan las columnas obligatorias ${faltantes.join(", ")}.`
        );
    }

    const tipoAlternativo = tipo === "CORTE" ? "REPOSICION" : "CORTE";
    const accionesTipo = new Set(
        Object.values(REGLAS[tipo]).flat().map(normalizarTexto)
    );
    const accionesAlternativas = new Set(
        Object.values(REGLAS[tipoAlternativo]).flat().map(normalizarTexto)
    );
    const accionesArchivo = filas
        .map(fila => normalizarTexto(fila[columnas.accion]))
        .filter(Boolean);

    if (
        accionesArchivo.length > 0 &&
        accionesArchivo.every(
            accion => accionesAlternativas.has(accion) && !accionesTipo.has(accion)
        )
    ) {
        throw new PlanillaInvalida(
            `El archivo parece corresponder a ${tipoAlternativo}, pero se seleccionó ${tipo}.`
        );
    }

    const registros = filas.map((fila, indice) => {
        const obtener = campo => {
            const columna = columnas[campo];
            return columna ? fila[columna] : "";
        };

        const aviso = String(obtener("aviso")).trim();
        const accion = String(obtener("accion")).trim();
        const cuadrilla = String(obtener("cuadrilla")).trim();
        const plataforma = String(obtener("plataforma")).trim();

        const fechaOriginal = obtener("fecha");
        const horaOriginal = obtener("hora");

        const fecha = fechaOriginal === ""
            ? null
            : convertirFecha(fechaOriginal);

        const hora = horaOriginal === ""
            ? null
            : convertirHora(horaOriginal);

        const errores = [];

        if (!aviso) {
            errores.push("Aviso vacío");
        }

        if (!cuadrilla) {
            errores.push("Cuadrilla vacía");
        }

        if (fechaOriginal !== "" && !fecha) {
            errores.push("Fecha inválida");
        }

        if (horaOriginal !== "" && !hora) {
            errores.push("Hora inválida");
        }

        const resultado = clasificar(
            tipo,
            accion,
            plataforma
        );

        return {
            fila: indice + 2,
            cuenta_contrato: String(obtener("cuenta")).trim() || null,
            aviso,
            fecha,
            hora,
            tipo,
            accion,
            cuadrilla,
            direccion: String(obtener("direccion") ?? "").trim() || null,
            localidad: String(obtener("localidad") ?? "").trim() || null,
            medidor: String(obtener("medidor") ?? "").trim() || null,
            estado_plataforma: plataforma || null,
            estado_respuesta: String(obtener("respuesta")).trim() || null,
            resultado,
            errores
        };
    });

    const resumen = {
        total: registros.length,
        completados: registros.filter(r => r.resultado === "COMPLETADO").length,
        fallidos: registros.filter(r => r.resultado === "FALLIDO").length,
        pendientes: registros.filter(r => r.resultado === "PENDIENTE").length,
        por_revisar: registros.filter(r => r.resultado === "POR_REVISAR").length,
        con_errores: registros.filter(r => r.errores.length > 0).length
    };

    return {
        hoja: nombreHoja,
        columnas_detectadas: columnas,
        resumen,
        registros
    };
}

module.exports = {
    PlanillaInvalida,
    procesarExcel,
    normalizarTexto
};
