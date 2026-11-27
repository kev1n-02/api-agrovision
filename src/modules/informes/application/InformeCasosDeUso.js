// =====================================================================
// CAPA APPLICATION · Casos de uso de informes
//   generar             → reúne todo el periodo y guarda un borrador
//   obtener / listar    → el productor solo ve informes emitidos
//   actualizarPropuesta → el técnico ajusta el estudio de mitigación
//   guardarDictamen     → el técnico escribe su dictamen y su aporte al tratamiento
//   emitir              → versión final, ya no cambia (exige el dictamen)
//
// El contenido (versión 2) se organiza en 8 secciones: identificación,
// diagnóstico, clima, resumen del diagnóstico (fichas con referencias),
// tratamiento, propuesta de estudio, dictamen del técnico y referencias APA 7.
//   pdf                 → descarga (con las fotos de las hojas)
// =====================================================================
const crypto = require('crypto');
const AppError = require('../../../shared/errors/AppError');
const { esFechaValida } = require('../../../shared/utils/fechas');
const { leerRango } = require('../../../shared/utils/rangoFechas');
const { resumir, evaluarCondiciones } = require('../../clima/domain/analisisClima');
const { calcularEvolucion } = require('../../tratamientos/domain/evolucion');
const Informe = require('../domain/Informe');
const { fichaEnfermedad, serieClimaDiaria, bibliografia, validarDictamen } = require('../domain/seccionesInforme');
const {
  DIAS_EXPOSICION, resumirDiagnosticos, enfermedadPrincipal, relacionarClima,
  proponerEstudio, propuestaEnTexto, recomendacionesEnTexto,
} = require('../domain/contenidoInforme');

const AVISO = 'Informe orientativo. Los diagnósticos los genera un modelo de inteligencia artificial y no reemplazan '
  + 'la evaluación de un ingeniero agrónomo. Las recomendaciones no constituyen una prescripción fitosanitaria. '
  + 'La relación con el clima indica asociación, no causalidad.';

/** Máximo de fotos de hojas que se ponen en el PDF. */
const MAX_FOTOS = 4;

/** Resta días a una fecha AAAA-MM-DD. */
function restarDias(fecha, dias) {
  const d = new Date(`${fecha}T00:00:00`);
  d.setDate(d.getDate() - dias);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

class InformeCasosDeUso {
  /**
   * Recibe un objeto con todas las dependencias, porque el informe usa datos de varios módulos.
   * @param {object} deps
   */
  constructor({
    informeRepository, accesoParcela, diagnosticoRepository, catalogoRepository,
    tratamientoRepository, medicionRepository, umbralRepository, generadorPdf, bitacora, almacenImagenes,
  }) {
    this.informeRepository = informeRepository;
    this.accesoParcela = accesoParcela;
    this.diagnosticoRepository = diagnosticoRepository;
    this.catalogoRepository = catalogoRepository;
    this.tratamientoRepository = tratamientoRepository;
    this.medicionRepository = medicionRepository;
    this.umbralRepository = umbralRepository;
    this.generadorPdf = generadorPdf;
    this.almacenImagenes = almacenImagenes; // para leer las fotos de las hojas
    this.bitacora = bitacora;
  }

  /** Genera el informe de una parcela para el periodo [desde, hasta] y lo guarda como borrador. */
  async generar(parcelaId, { desde, hasta } = {}, actor) {
    if (!esFechaValida(String(desde || '')) || !esFechaValida(String(hasta || ''))) {
      throw new AppError('Indique el periodo del informe.', 422, [
        { campo: 'desde', mensaje: 'Fecha de inicio con formato AAAA-MM-DD.' },
        { campo: 'hasta', mensaje: 'Fecha de fin con formato AAAA-MM-DD.' },
      ]);
    }
    const periodo = leerRango(desde, hasta); // valida que desde <= hasta y máximo 366 días
    const { parcela, finca } = await this.accesoParcela.verificar(parcelaId, actor, 'ver');

    // ---------- 1. Diagnósticos del periodo ----------
    const diagnosticos = await this.diagnosticoRepository.listar({ parcelaId, desde: periodo.desde, hasta: periodo.hasta });
    const enfermedades = await this.catalogoRepository.listarEnfermedades();
    const idsSanas = new Set(enfermedades.filter((e) => e.esSana).map((e) => e.id));
    const resumenDiagnosticos = resumirDiagnosticos(diagnosticos);

    // ---------- 2. Tratamientos que estuvieron vigentes en el periodo ----------
    const todos = await this.tratamientoRepository.listar({ parcelaId });
    const vigentes = todos.filter((t) => t.fechaInicio <= periodo.hasta && (!t.fechaFin || t.fechaFin >= periodo.desde));
    const tratamientos = [];
    for (const t of vigentes) {
      const evaluaciones = (await this.tratamientoRepository.listarSeguimientos(t.id)).filter((e) => e.fecha <= periodo.hasta);
      tratamientos.push({
        id: t.id, enfermedadId: t.enfermedadId, enfermedad: t.enfermedad, codigo: t.codigo, objetivo: t.objetivo, acciones: t.acciones,
        producto: t.producto, fechaInicio: t.fechaInicio, fechaFin: t.fechaFin, estado: t.estado, responsable: t.responsable,
        // Datos de la etiqueta del producto (solo control químico o mixto)
        tipoControl: t.tipoControl, ingredienteActivo: t.ingredienteActivo, registroAgrocalidad: t.registroAgrocalidad,
        dosis: t.dosis, carenciaDias: t.carenciaDias, reingresoHoras: t.reingresoHoras, epp: t.epp,
        evaluaciones: evaluaciones.map((e) => ({ fecha: e.fecha, hojasEvaluadas: e.hojasEvaluadas, hojasAfectadas: e.hojasAfectadas, severidad: e.severidad })),
        evolucion: calcularEvolucion(evaluaciones),
      });
    }

    // ---------- 3. Enfermedad principal y sus recomendaciones ----------
    const principal = enfermedadPrincipal(resumenDiagnosticos, tratamientos, idsSanas);
    const idsEnfermas = new Set(resumenDiagnosticos.porEnfermedad.map((e) => e.enfermedadId).filter((id) => !idsSanas.has(id)));
    if (principal) idsEnfermas.add(principal.enfermedadId);
    const recomendaciones = [];
    const referenciasUsadas = [];   // para la sección 8 (bibliografía)
    for (const id of idsEnfermas) {
      const lista = await this.catalogoRepository.listarRecomendaciones(id, true);
      recomendaciones.push(...lista.map((r) => ({
        enfermedadId: r.enfermedadId, enfermedad: r.enfermedad, tipo: r.tipo, descripcion: r.descripcion, fuente: r.fuente,
        // Origen: "referencial" (literatura) o "validada" (con el aporte del técnico)
        estado: r.estado, notaTecnico: r.notaTecnico, validadaPor: r.validadaPor, fechaValidacion: r.fechaValidacion,
        referenciaId: r.referencia ? r.referencia.id : null,
      })));
      referenciasUsadas.push(...lista.map((r) => r.referencia).filter(Boolean));
    }

    // ---------- 3b. Fichas de las enfermedades (sección 4: resumen del diagnóstico) ----------
    const fichas = [];
    for (const id of idsEnfermas) {
      const enfermedad = enfermedades.find((e) => e.id === id);
      if (!enfermedad) continue;
      const referencias = await this.catalogoRepository.referenciasDeEnfermedad(id);
      fichas.push(fichaEnfermedad(enfermedad, referencias));
      referenciasUsadas.push(...referencias);
    }

    // ---------- 4. Clima ----------
    // Se consultan también los 14 días ANTERIORES al periodo, porque la infección
    // ocurre días antes de que aparezcan los síntomas.
    const desdeClima = restarDias(periodo.desde, DIAS_EXPOSICION);
    const mediciones = await this.medicionRepository.listarPorParcela(parcelaId, desdeClima, periodo.hasta);
    const umbrales = await this.listarUmbrales();
    const condiciones = mediciones.length ? evaluarCondiciones(mediciones, umbrales) : [];
    const resumenClima = resumir(mediciones.filter((m) => m.fecha >= periodo.desde));
    const relacion = relacionarClima(resumenDiagnosticos, condiciones, mediciones.length > 0, idsSanas);
    // Referencias de los umbrales de clima de las enfermedades del informe
    for (const u of umbrales) {
      if (u.referencia && u.referencia.id && idsEnfermas.has(u.enfermedadId)) {
        const referencia = await this.catalogoRepository.buscarReferencia(u.referencia.id);
        if (referencia) referenciasUsadas.push(referencia);
      }
    }

    // ---------- 5. Propuesta de estudio de mitigación ----------
    const propuesta = proponerEstudio(principal, tratamientos, recomendaciones, parcela.codigo);

    // ---------- Contenido completo ("foto" de los datos) ----------
    const contenido = {
      version: 2,   // 8 secciones; los informes anteriores no tienen este campo
      identificacion: {
        finca: finca.nombre, provincia: finca.provincia, canton: finca.canton, propietario: finca.propietario,
        parcela: parcela.codigo, variedad: parcela.variedad, superficie: parcela.superficie, numeroArboles: parcela.numeroArboles,
        periodo, generadoPor: actor.id,
      },
      diagnosticos: {
        resumen: resumenDiagnosticos,
        lista: diagnosticos.map((d) => ({
          id: d.id, fecha: d.fecha, enfermedad: d.enfermedad, confianza: d.confianza, concluyente: d.concluyente,
          estado: d.estado, enfermedadConfirmada: d.enfermedadConfirmada, advertencias: d.advertencias,
          codigo: d.codigoConfirmada || d.codigo, modelo: d.modelo,
        })),
      },
      fichas,
      enfermedadPrincipal: principal,
      recomendaciones,
      tratamientos,
      clima: {
        resumen: resumenClima,
        serieDiaria: serieClimaDiaria(mediciones.filter((m) => m.fecha >= periodo.desde)),
        ventanaConsultada: { desde: desdeClima, hasta: periodo.hasta },
        condiciones: condiciones.map((c) => ({ enfermedad: c.enfermedad, codigo: c.codigo, favorable: c.favorable, horasFavorables: c.horasFavorables, periodos: c.periodos.length, umbral: c.umbral })),
        relacion,
      },
      aporteTratamiento: null,   // lo escribe el técnico (sección 5)
      propuesta,
      referencias: bibliografia(referenciasUsadas),
      aviso: AVISO,
    };

    // Tratamiento de la enfermedad principal con más evaluaciones: da la incidencia inicial y final.
    const conDatos = principal
      ? tratamientos.filter((t) => t.enfermedadId === principal.enfermedadId).sort((a, b) => b.evolucion.evaluaciones - a.evolucion.evaluaciones)[0]
      : null;

    const id = await this.informeRepository.crear({
      parcelaId,
      usuarioId: actor.id,
      enfermedadId: principal ? principal.enfermedadId : null,
      desde: periodo.desde,
      hasta: periodo.hasta,
      totalDiagnosticos: resumenDiagnosticos.total,
      temperaturaPromedio: resumenClima.temperatura.promedio,
      humedadPromedio: resumenClima.humedad.promedio,
      luminosidadPromedio: resumenClima.luminosidad.promedio,
      incidenciaInicial: conDatos ? conDatos.evolucion.lineaBase : null,
      incidenciaFinal: conDatos ? conDatos.evolucion.actual : null,
      analisisClima: relacion.texto,
      recomendaciones: recomendacionesEnTexto(recomendaciones),
      propuesta: propuestaEnTexto(propuesta),
      contenido,
    });

    await this.registrar(actor, 'GENERAR_INFORME', id, `${periodo.desde} a ${periodo.hasta}`);
    return this.obtener(id, actor);
  }

  async obtener(id, actor) {
    return this.buscarConPermiso(id, actor);
  }

  /** El productor solo ve informes emitidos de sus fincas. */
  async listar({ parcelaId = null, estado = null }, actor) {
    if (estado && !['borrador', 'emitido'].includes(estado)) {
      throw new AppError('El estado debe ser borrador o emitido.', 400);
    }
    if (parcelaId) {
      await this.accesoParcela.verificar(parcelaId, actor, 'ver');
    }
    const esProductor = actor.rol === 'PRODUCTOR';
    return this.informeRepository.listar({
      parcelaId,
      duenoId: !parcelaId && esProductor ? actor.id : null,
      estado: esProductor ? 'emitido' : estado,
    });
  }

  /** El técnico ajusta la propuesta de estudio mientras el informe es borrador. */
  async actualizarPropuesta(id, datos, actor) {
    const informe = await this.buscarBorrador(id, actor);
    const cambios = Informe.validarPropuesta(datos);
    const propuesta = { ...informe.contenido.propuesta, ...cambios, editadoPorTecnico: true };
    const contenido = { ...informe.contenido, propuesta };
    await this.informeRepository.actualizarContenido(id, contenido, propuestaEnTexto(propuesta));
    await this.registrar(actor, 'EDITAR_PROPUESTA_INFORME', id);
    return this.obtener(id, actor);
  }

  /**
   * Dictamen del técnico (sección 7) y su aporte oficial al tratamiento (sección 5).
   * Solo mientras el informe es borrador.
   */
  async guardarDictamen(id, datos, actor) {
    const informe = await this.buscarBorrador(id, actor);
    const { dictamen, aporteTratamiento } = validarDictamen(datos);
    const contenido = { ...informe.contenido, aporteTratamiento };
    await this.informeRepository.guardarDictamen(id, dictamen, contenido);
    await this.registrar(actor, 'DICTAMEN_INFORME', id);
    return this.obtener(id, actor);
  }

  /** Versión final: desde aquí no cambia y la puede ver el productor. */
  async emitir(id, actor) {
    const informe = await this.buscarBorrador(id, actor);
    // Un informe oficial lleva siempre la conclusión firmada del técnico.
    if (!informe.dictamen) {
      throw new AppError('Escriba el dictamen del técnico antes de emitir el informe.', 422, [
        { campo: 'dictamen', mensaje: 'El dictamen es obligatorio para emitir.' },
      ]);
    }
    await this.informeRepository.emitir(id, actor.id);
    await this.registrar(actor, 'EMITIR_INFORME', id);
    return this.obtener(id, actor);
  }

  /** @returns {Promise<{ contenido: Buffer, nombre: string }>} */
  async pdf(id, actor) {
    const informe = await this.buscarConPermiso(id, actor);
    const fotos = await this.fotosDelInforme(informe.contenido);
    const contenido = await this.generadorPdf.generar(informe.contenido, {
      id: informe.id, estado: informe.estado, fechaCrea: informe.fechaCrea, fechaEmision: informe.fechaEmision,
      generadoPor: informe.generadoPor, emitidoPor: informe.emitidoPor, dictamen: informe.dictamen,
      incidenciaInicial: informe.incidenciaInicial, incidenciaFinal: informe.incidenciaFinal,
    }, fotos);
    return { contenido, nombre: `informe-${informe.id}-${informe.parcela}-${informe.hasta}.pdf` };
  }

  /**
   * Fotos de las hojas para el PDF (hasta 4): primero las de la enfermedad
   * principal y, entre ellas, las de mayor confianza (la misma regla de la web).
   * Se salta una foto si no se encuentra o si su huella SHA-256 no coincide
   * con la registrada (pudo ser alterada): el informe no muestra fotos dudosas.
   * @returns {Promise<Array<{ imagen: Buffer, enfermedad: string, confianza: number, fecha: string }>>}
   */
  async fotosDelInforme(contenido) {
    if (!this.almacenImagenes) return [];
    const principal = contenido.enfermedadPrincipal ? contenido.enfermedadPrincipal.enfermedad : null;
    const ordenados = contenido.diagnosticos.lista
      .map((d) => ({ ...d, final: d.enfermedadConfirmada || d.enfermedad }))
      .sort((a, b) => Number(b.final === principal) - Number(a.final === principal) || b.confianza - a.confianza);

    const fotos = [];
    for (const d of ordenados) {
      if (fotos.length === MAX_FOTOS) break;
      try {
        const { ruta, hash } = await this.diagnosticoRepository.datosImagen(d.id);
        const imagen = await this.almacenImagenes.leer(ruta);
        const huella = crypto.createHash('sha256').update(imagen).digest('hex');
        if (hash && huella !== hash) continue;
        fotos.push({ imagen, enfermedad: d.final, confianza: d.confianza, fecha: d.fecha });
      } catch (error) {
        // Sin esa foto el informe igual se genera: se sigue con las demás.
      }
    }
    return fotos;
  }

  // ---------- Ayudantes ----------

  async buscarConPermiso(id, actor) {
    const informe = await this.informeRepository.buscarPorId(id);
    if (!informe) {
      throw new AppError('El informe no existe.', 404);
    }
    await this.accesoParcela.verificar(informe.parcelaId, actor, 'ver');
    if (actor.rol === 'PRODUCTOR' && !informe.estaEmitido()) {
      throw new AppError('El informe todavía no ha sido emitido por el técnico.', 403);
    }
    return informe;
  }

  async buscarBorrador(id, actor) {
    const informe = await this.buscarConPermiso(id, actor);
    if (informe.estaEmitido()) {
      throw new AppError('El informe ya fue emitido: no se puede modificar. Genere uno nuevo si necesita cambios.', 400);
    }
    return informe;
  }

  /**
   * Umbrales de clima. Si todavía no se ejecutó el script 05 (sensores),
   * la tabla no existe: el informe se genera igual, sin análisis de umbrales.
   */
  async listarUmbrales() {
    try {
      return await this.umbralRepository.listar();
    } catch (error) {
      if (error.code === '42P01') return []; // 42P01 = la tabla no existe
      throw error;
    }
  }

  async registrar(actor, accion, informeId, detalle = null) {
    await this.bitacora.registrar({ usuarioId: actor.id, accion, tabla: 'informe', registroId: informeId, resultado: 'exito', detalle });
  }
}

module.exports = InformeCasosDeUso;
