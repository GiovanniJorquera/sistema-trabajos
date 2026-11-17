const express = require("express");
const personalRepository = require("../repositories/personal.repository");
const {
    verificarToken,
    permitirRoles
} = require("../middleware/auth.middleware");

const router = express.Router();

// ======================================
// CUADRILLAS
// ======================================

// GET: consultar todas las cuadrillas
router.get("/cuadrillas", verificarToken, async (_req, res, next) => {
    try {
        const rows = await personalRepository.listarCuadrillas();
        res.json({
            success: true,
            total: rows.length,
            data: rows
        });
    } catch (error) {
        next(error);
    }
});

// POST: crear una cuadrilla
router.post(
    "/cuadrillas",
    verificarToken,
    permitirRoles("ADMIN"),
    async (req, res, next) => {
        try {
            const nueva = await personalRepository.crearCuadrilla(req.body);
            res.status(201).json({
                success: true,
                message: "Cuadrilla creada correctamente",
                data: nueva
            });
        } catch (error) {
            if (error.status) {
                return res.status(error.status).json({
                    success: false,
                    message: error.message
                });
            }
            next(error);
        }
    }
);

// PUT: actualizar una cuadrilla (nombre, lider_id, activa)
router.put(
    "/cuadrillas/:id",
    verificarToken,
    permitirRoles("ADMIN"),
    async (req, res, next) => {
        try {
            const actualizada = await personalRepository.actualizarCuadrilla(
                req.params.id,
                req.body
            );
            res.json({
                success: true,
                message: "Cuadrilla actualizada correctamente",
                data: actualizada
            });
        } catch (error) {
            if (error.status) {
                return res.status(error.status).json({
                    success: false,
                    message: error.message
                });
            }
            next(error);
        }
    }
);

// ======================================
// TRABAJADORES
// ======================================

// GET: consultar todos los trabajadores
router.get("/trabajadores", verificarToken, async (_req, res, next) => {
    try {
        const rows = await personalRepository.listarTrabajadores();
        res.json({
            success: true,
            total: rows.length,
            data: rows
        });
    } catch (error) {
        next(error);
    }
});

// PUT: asignar o cambiar trabajador de cuadrilla
router.put(
    "/trabajadores/:id/cuadrilla",
    verificarToken,
    permitirRoles("ADMIN"),
    async (req, res, next) => {
        try {
            const { cuadrilla_id } = req.body;
            const resultado = await personalRepository.asignarTrabajadorCuadrilla(
                req.params.id,
                cuadrilla_id
            );
            res.json({
                success: true,
                message: "Cuadrilla del trabajador actualizada",
                data: resultado
            });
        } catch (error) {
            if (error.status) {
                return res.status(error.status).json({
                    success: false,
                    message: error.message
                });
            }
            next(error);
        }
    }
);

// POST: crear un trabajador
router.post(
    "/trabajadores",
    verificarToken,
    permitirRoles("ADMIN"),
    async (req, res, next) => {
        try {
            const nuevo = await personalRepository.crearTrabajador(req.body);
            res.status(201).json({
                success: true,
                message: "Trabajador creado correctamente",
                data: nuevo
            });
        } catch (error) {
            if (error.status) {
                return res.status(error.status).json({
                    success: false,
                    message: error.message
                });
            }
            next(error);
        }
    }
);

module.exports = router;
