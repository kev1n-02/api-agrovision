// =====================================================================
// CAPA APPLICATION · Caso de uso: iniciar sesión
// Pasos:
//   1. Verificar que lleguen correo y contraseña.
//   2. Revisar el límite de intentos fallidos (por correo y por IP).
//   3. Buscar el usuario por correo.
//   4. Comparar la contraseña con el hash guardado (Bcrypt). Si el correo
//      no existe, se compara igual contra un hash al azar, para que la
//      respuesta tarde lo mismo.
//   5. Verificar que el usuario esté activo.
//   6. Generar el token JWT y registrar el evento en la bitácora.
// =====================================================================
const AppError = require('../../../shared/errors/AppError');

class IniciarSesion {
  /**
   * @param {import('../domain/UsuarioRepository')} usuarioRepository
   * @param {{ comparar: Function, obtenerHashFicticio: Function }} servicioContrasena
   * @param {{ generarToken: Function }} servicioToken
   * @param {import('../../../shared/bitacora/BitacoraRepository')} bitacora
   * @param {{ porCorreo: import('../../../shared/security/limiteIntentos'),
   *           porIp: import('../../../shared/security/limiteIntentos') }} limites
   */
  constructor(usuarioRepository, servicioContrasena, servicioToken, bitacora, limites) {
    this.usuarioRepository = usuarioRepository;
    this.servicioContrasena = servicioContrasena;
    this.servicioToken = servicioToken;
    this.bitacora = bitacora;
    this.limites = limites;
  }

  /**
   * @param {{ correo: string, contrasena: string }} credenciales
   * @param {string|null} ip  IP desde donde se intenta el login
   * @returns {Promise<{ token: string, usuario: object }>}
   */
  async ejecutar({ correo, contrasena } = {}, ip = null) {
    const errores = [];
    if (!correo) errores.push({ campo: 'correo', mensaje: 'Ingrese su correo.' });
    if (!contrasena) errores.push({ campo: 'contrasena', mensaje: 'Ingrese su contraseña.' });
    if (errores.length > 0) {
      throw new AppError('Ingrese correo y contraseña.', 400, errores);
    }

    const correoLimpio = String(correo).trim().toLowerCase();
    const claveIp = `ip:${ip}`;

    // Bloqueado por demasiados fallos: no se revisa la contraseña (ni aunque sea correcta).
    this.limites.porIp.verificar(claveIp);
    this.limites.porCorreo.verificar(correoLimpio);

    const usuario = await this.usuarioRepository.buscarPorCorreo(correoLimpio);

    // Mismo mensaje y mismo tiempo si el correo no existe o si la contraseña
    // es incorrecta: así no se revela qué correos están registrados.
    const hash = usuario ? usuario.contrasenaHash : await this.servicioContrasena.obtenerHashFicticio();
    const coincide = (await this.servicioContrasena.comparar(String(contrasena), hash)) && usuario !== null;

    if (!coincide) {
      this.limites.porIp.registrarFallo(claveIp);
      const fallos = this.limites.porCorreo.registrarFallo(correoLimpio);
      await this.bitacora.registrar({
        usuarioId: usuario ? usuario.id : null,
        accion: fallos >= this.limites.porCorreo.maximo ? 'LOGIN_BLOQUEADO' : 'LOGIN',
        tabla: 'usuario',
        resultado: 'fallo',
        detalle: `Credenciales incorrectas (intento ${fallos} de ${this.limites.porCorreo.maximo})`,
        ip,
      });
      throw new AppError('Correo o contraseña incorrectos.', 401);
    }

    if (!usuario.activo) {
      throw new AppError('Su usuario está inactivo. Comuníquese con el administrador.', 403);
    }

    // Ingreso correcto: se borran los fallos de ese correo.
    this.limites.porCorreo.limpiar(correoLimpio);

    const token = this.servicioToken.generarToken({ id: usuario.id, rol: usuario.rol });

    await this.bitacora.registrar({
      usuarioId: usuario.id,
      accion: 'LOGIN',
      tabla: 'usuario',
      registroId: usuario.id,
      resultado: 'exito',
      detalle: usuario.debeCambiar ? 'Con contraseña temporal' : null,
      ip,
    });

    return { token, usuario: usuario.datosPublicos() };
  }
}

module.exports = IniciarSesion;
