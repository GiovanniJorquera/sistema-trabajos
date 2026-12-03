function limitarFrecuencia({ maximo, ventanaMs, clave, mensaje }) {
    const intentos = new Map();
    const capacidad = 10000;
    const limpieza = setInterval(() => {
        const ahora = Date.now();
        for (const [id, entrada] of intentos) {
            if (entrada.vence <= ahora) intentos.delete(id);
        }
    }, ventanaMs);
    limpieza.unref();

    return (req, res, next) => {
        const id = clave(req);
        const ahora = Date.now();
        let entrada = intentos.get(id);
        if (!entrada || entrada.vence <= ahora) {
            if (!entrada && intentos.size >= capacidad) {
                res.set("Retry-After", String(Math.ceil(ventanaMs / 1000)));
                return res.status(429).json({ success: false, message: mensaje });
            }
            entrada = { total: 0, vence: ahora + ventanaMs };
            intentos.set(id, entrada);
        }
        if (entrada.total >= maximo) {
            res.set("Retry-After", String(Math.ceil((entrada.vence - ahora) / 1000)));
            return res.status(429).json({ success: false, message: mensaje });
        }
        entrada.total++;
        next();
    };
}

module.exports = { limitarFrecuencia };
