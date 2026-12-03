const roles = new Set(["ADMIN", "OFICINA", "CONTADOR", "TRABAJADOR"]);

const permisos = Object.freeze({
    administracion: Object.freeze(["ADMIN"]),
    consultaGlobalTrabajos: Object.freeze(["ADMIN", "CONTADOR"]),
    coordinacion: Object.freeze(["ADMIN", "OFICINA"]),
    importacion: Object.freeze(["ADMIN"]),
    cierreTerreno: Object.freeze(["ADMIN", "TRABAJADOR"])
});

function alcanceTrabajador(usuario) {
    if (usuario.rol !== "TRABAJADOR" || !usuario.trabajador_id) return null;
    return { trabajadorId: usuario.trabajador_id, cuadrillaId: usuario.cuadrilla_id };
}

function trabajoEnAlcance(usuario, trabajo) {
    const alcance = alcanceTrabajador(usuario);
    return !!alcance && (trabajo.trabajador_id === alcance.trabajadorId ||
        (alcance.cuadrillaId != null && trabajo.cuadrilla_id === alcance.cuadrillaId));
}

module.exports = { roles, permisos, alcanceTrabajador, trabajoEnAlcance };
