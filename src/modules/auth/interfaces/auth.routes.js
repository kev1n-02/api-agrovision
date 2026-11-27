// =====================================================================
// CAPA INTERFACES · Rutas del módulo de autenticación
// Aquí también se "arma" el módulo: se crean las implementaciones
// concretas (PostgreSQL, Bcrypt, JWT) y se entregan a los casos de uso.
// Es el único lugar del módulo que conoce todas las piezas.
// =====================================================================
const express = require('express');

const { pool } = require('../../../config/database');
const contrasena = require('../../../shared/security/contrasena');
const token = require('../../../shared/security/token');
const BitacoraRepository = require('../../../shared/bitacora/BitacoraRepository');
const LimiteIntentos = require('../../../shared/security/limiteIntentos');
const { requiereToken } = require('../../../shared/middlewares/auth.middleware');

const PgUsuarioRepository = require('../infrastructure/PgUsuarioRepository');
const IniciarSesion = require('../application/IniciarSesion');
const ObtenerPerfil = require('../application/ObtenerPerfil');
const CambiarContrasena = require('../application/CambiarContrasena');
const AuthController = require('./auth.controller');

// ---------- Armado de dependencias ----------
const usuarioRepository = new PgUsuarioRepository(pool);
const bitacora = new BitacoraRepository(pool);

// Límite de intentos fallidos de login (hallazgo A3):
//   - 5 por correo cada 15 minutos (protege cada cuenta)
//   - 20 por IP cada 15 minutos (frena a quien prueba muchos correos)
const limites = {
  porCorreo: new LimiteIntentos({ maximo: 5, minutos: 15 }),
  porIp: new LimiteIntentos({ maximo: 20, minutos: 15 }),
};

const controller = new AuthController(
  new IniciarSesion(usuarioRepository, contrasena, token, bitacora, limites),
  new ObtenerPerfil(usuarioRepository),
  new CambiarContrasena(usuarioRepository, contrasena, bitacora),
);

// ---------- Rutas ----------
const router = express.Router();

// No hay registro público: las cuentas las crea el administrador (POST /usuarios).
router.post('/login', controller.login);
router.get('/perfil', requiereToken, controller.perfil);
router.patch('/contrasena', requiereToken, controller.contrasena);

module.exports = router;
