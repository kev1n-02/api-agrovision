// =====================================================================
// CAPA APPLICATION · Casos de uso de la biblioteca agronómica
// Consultar: cualquier usuario con sesión.
// Modificar: ADMINISTRADOR y TECNICO (lo controla la ruta).
// Validar recomendaciones: solo TECNICO (es un criterio profesional).
// =====================================================================
const AppError = require('../../../shared/errors/AppError');
const Enfermedad = require('../domain/Enfermedad');
const Recomendacion = require('../domain/Recomendacion');
const Referencia = require('../domain/Referencia');

// Quién puede ver recomendaciones y referencias desactivadas.
const GESTIONAN = ['ADMINISTRADOR', 'TECNICO'];

class CatalogoCasosDeUso {
  /**
   * @param {import('../domain/CatalogoRepository')} catalogoRepository
   * @param {import('../../../shared/bitacora/BitacoraRepository')} bitacora
   */
  constructor(catalogoRepository, bitacora) {
    this.catalogoRepository = catalogoRepository;
    this.bitacora = bitacora;
  }

  // ---------- Enfermedades ----------

  async listarEnfermedades() {
    return this.catalogoRepository.listarEnfermedades();
  }

  /** Devuelve la enfermedad con sus fuentes y sus recomendaciones. */
  async obtenerEnfermedad(id, actor) {
    const enfermedad = await this.buscarEnfermedad(id);
    const [referencias, recomendaciones] = await Promise.all([
      this.catalogoRepository.referenciasDeEnfermedad(id),
      this.catalogoRepository.listarRecomendaciones(id, !GESTIONAN.includes(actor.rol)),
    ]);
    return { ...enfermedad, referencias, recomendaciones };
  }

  async actualizarEnfermedad(id, datos, actor) {
    await this.buscarEnfermedad(id);
    const limpio = Enfermedad.validarEdicion(datos);
    const enfermedad = await this.catalogoRepository.actualizarEnfermedad(id, limpio);
    await this.registrar(actor, 'EDITAR_ENFERMEDAD', 'enfermedad', id);
    return enfermedad;
  }

  /** Agrega una fuente que respalda la información de la enfermedad. */
  async vincularReferencia(enfermedadId, referenciaId, actor) {
    await this.buscarEnfermedad(enfermedadId);
    await this.buscarReferenciaActiva(referenciaId);
    await this.catalogoRepository.vincularReferencia(enfermedadId, referenciaId);
    await this.registrar(actor, 'VINCULAR_REFERENCIA', 'enfermedad_referencia', enfermedadId, `referencia ${referenciaId}`);
    return this.catalogoRepository.referenciasDeEnfermedad(enfermedadId);
  }

  async desvincularReferencia(enfermedadId, referenciaId, actor) {
    await this.buscarEnfermedad(enfermedadId);
    await this.catalogoRepository.desvincularReferencia(enfermedadId, referenciaId);
    await this.registrar(actor, 'DESVINCULAR_REFERENCIA', 'enfermedad_referencia', enfermedadId, `referencia ${referenciaId}`);
    return this.catalogoRepository.referenciasDeEnfermedad(enfermedadId);
  }

  // ---------- Referencias ----------

  async listarReferencias(actor) {
    return this.catalogoRepository.listarReferencias(!GESTIONAN.includes(actor.rol));
  }

  async obtenerReferencia(id) {
    return this.buscarReferencia(id);
  }

  async crearReferencia(datos, actor) {
    const limpio = Referencia.validar(datos);
    await this.codigoLibre(limpio.codigo);
    const referencia = await this.catalogoRepository.crearReferencia(limpio, actor.id);
    await this.registrar(actor, 'CREAR_REFERENCIA', 'referencia', referencia.id);
    return referencia;
  }

  async actualizarReferencia(id, datos, actor) {
    await this.buscarReferencia(id);
    const limpio = Referencia.validar(datos);
    await this.codigoLibre(limpio.codigo, id);
    const referencia = await this.catalogoRepository.actualizarReferencia(id, limpio, actor.id);
    await this.registrar(actor, 'EDITAR_REFERENCIA', 'referencia', id);
    return referencia;
  }

  /** Borrado lógico: una referencia desactivada ya no se puede elegir para nuevas recomendaciones. */
  async cambiarEstadoReferencia(id, activo, actor) {
    if (typeof activo !== 'boolean') {
      throw new AppError('El estado no es válido.', 422, [{ campo: 'activo', mensaje: 'Debe ser true o false.' }]);
    }
    await this.buscarReferencia(id);
    const referencia = await this.catalogoRepository.cambiarEstadoReferencia(id, activo, actor.id);
    await this.registrar(actor, activo ? 'ACTIVAR_REFERENCIA' : 'DESACTIVAR_REFERENCIA', 'referencia', id);
    return referencia;
  }

  // ---------- Recomendaciones ----------

  async listarRecomendaciones(enfermedadId, actor) {
    await this.buscarEnfermedad(enfermedadId);
    return this.catalogoRepository.listarRecomendaciones(enfermedadId, !GESTIONAN.includes(actor.rol));
  }

  async crearRecomendacion(enfermedadId, datos, actor) {
    await this.buscarEnfermedad(enfermedadId);
    const limpio = Recomendacion.validar(datos);
    const referencia = await this.buscarReferenciaActiva(limpio.referenciaId);
    const recomendacion = await this.catalogoRepository.crearRecomendacion(
      enfermedadId, { ...limpio, fuente: referencia.citaCorta }, actor.id,
    );
    await this.registrar(actor, 'CREAR_RECOMENDACION', 'recomendacion', recomendacion.id);
    return recomendacion;
  }

  /** Editar devuelve la recomendación a "referencial" (el técnico debe revisarla otra vez). */
  async actualizarRecomendacion(id, datos, actor) {
    await this.buscarRecomendacion(id);
    const limpio = Recomendacion.validar(datos);
    const referencia = await this.buscarReferenciaActiva(limpio.referenciaId);
    const recomendacion = await this.catalogoRepository.actualizarRecomendacion(
      id, { ...limpio, fuente: referencia.citaCorta }, actor.id,
    );
    await this.registrar(actor, 'EDITAR_RECOMENDACION', 'recomendacion', id);
    return recomendacion;
  }

  /** Borrado lógico: una recomendación desactivada ya no aparece en los informes. */
  async cambiarEstadoRecomendacion(id, activo, actor) {
    if (typeof activo !== 'boolean') {
      throw new AppError('El estado no es válido.', 422, [{ campo: 'activo', mensaje: 'Debe ser true o false.' }]);
    }
    await this.buscarRecomendacion(id);
    const recomendacion = await this.catalogoRepository.cambiarEstadoRecomendacion(id, activo, actor.id);
    await this.registrar(actor, activo ? 'ACTIVAR_RECOMENDACION' : 'DESACTIVAR_RECOMENDACION', 'recomendacion', id);
    return recomendacion;
  }

  /**
   * El técnico revisa una recomendación de la literatura y deja su aporte
   * oficial para la zona. Queda registrado quién y cuándo la validó.
   */
  async validarRecomendacion(id, nota, actor) {
    const recomendacion = await this.buscarRecomendacion(id);
    if (!recomendacion.activo) {
      throw new AppError('No se puede validar una recomendación inactiva.', 400);
    }
    if (!recomendacion.referencia) {
      throw new AppError('La recomendación no tiene referencia. Edítela y elija su fuente antes de validarla.', 400);
    }
    const limpia = Recomendacion.validarNota(nota);
    const validada = await this.catalogoRepository.validarRecomendacion(id, limpia, actor.id);
    await this.registrar(actor, 'VALIDAR_RECOMENDACION', 'recomendacion', id);
    return validada;
  }

  // ---------- Modelos ----------

  async listarModelos() {
    return this.catalogoRepository.listarModelos();
  }

  // ---------- Ayudantes ----------

  async buscarEnfermedad(id) {
    const enfermedad = await this.catalogoRepository.buscarEnfermedad(id);
    if (!enfermedad) throw new AppError('La enfermedad no existe.', 404);
    return enfermedad;
  }

  async buscarReferencia(id) {
    const referencia = await this.catalogoRepository.buscarReferencia(id);
    if (!referencia) throw new AppError('La referencia no existe.', 404);
    return referencia;
  }

  /** Para usar una referencia en algo nuevo, debe existir y estar activa. */
  async buscarReferenciaActiva(id) {
    const referencia = await this.catalogoRepository.buscarReferencia(id);
    if (!referencia || !referencia.activo) {
      throw new AppError('La referencia no existe o está inactiva.', 422, [
        { campo: 'referenciaId', mensaje: 'Seleccione una referencia activa de la biblioteca.' },
      ]);
    }
    return referencia;
  }

  async codigoLibre(codigo, excluirId = null) {
    if (await this.catalogoRepository.existeCodigoReferencia(codigo, excluirId)) {
      throw new AppError('Ya existe una referencia con ese código.', 409, [{ campo: 'codigo', mensaje: 'Use otro código.' }]);
    }
  }

  async buscarRecomendacion(id) {
    const recomendacion = await this.catalogoRepository.buscarRecomendacion(id);
    if (!recomendacion) throw new AppError('La recomendación no existe.', 404);
    return recomendacion;
  }

  async registrar(actor, accion, tabla, registroId, detalle = null) {
    await this.bitacora.registrar({ usuarioId: actor.id, accion, tabla, registroId, resultado: 'exito', detalle });
  }
}

module.exports = CatalogoCasosDeUso;
