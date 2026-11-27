// =====================================================================
// CAPA DOMAIN · Entidad Tratamiento
// Plan de manejo que el técnico define para una enfermedad en una parcela.
// Estados:
//   activo    → en curso: se pueden registrar seguimientos
//   cerrado   → terminó (se evalúa su resultado en el informe)
//   cancelado → se suspendió
// Un tratamiento cerrado o cancelado ya no se modifica: queda como historial.
//
// Tipo de control:
//   cultural  → poda, retiro de hojarasca, etc. (sin productos)
//   biologico → con un agente o producto biológico
//   quimico   → con un plaguicida
//   mixto     → cultural + químico
// Si hay un plaguicida (químico o mixto), la Ley Orgánica de Sanidad
// Agropecuaria y la Decisión 804 de la CAN exigen usar productos con
// registro vigente en Agrocalidad y respetar la etiqueta. Por eso son
// obligatorios: producto, ingrediente activo, número de registro, dosis
// de etiqueta y periodo de carencia. La app no recomienda productos ni
// dosis: los registra el técnico.
// =====================================================================
const AppError = require('../../../shared/errors/AppError');
const { esFechaValida } = require('../../../shared/utils/fechas');

const texto = (valor) => (valor === undefined || valor === null ? '' : String(valor).trim());

const TIPOS_CONTROL = ['cultural', 'biologico', 'quimico', 'mixto'];
const CON_PLAGUICIDA = ['quimico', 'mixto'];

/** Número entero >= 0, o null si viene vacío. Devuelve NaN si no es válido. */
function enteroOpcional(valor) {
  if (valor === undefined || valor === null || String(valor).trim() === '') return null;
  const n = Number(valor);
  return Number.isInteger(n) && n >= 0 && n <= 32767 ? n : NaN;
}

class Tratamiento {
  constructor(datos) {
    this.id = datos.id;
    this.parcelaId = datos.parcelaId;
    this.parcela = datos.parcela;
    this.fincaId = datos.fincaId;
    this.finca = datos.finca;
    this.diagnosticoId = datos.diagnosticoId;   // diagnóstico que lo originó (opcional)
    this.enfermedadId = datos.enfermedadId;
    this.enfermedad = datos.enfermedad;
    this.codigo = datos.codigo;                 // código de la enfermedad (scab, rust...)
    this.responsableId = datos.responsableId;   // técnico responsable
    this.responsable = datos.responsable;
    this.objetivo = datos.objetivo;
    this.acciones = datos.acciones;             // ej.: poda sanitaria, retiro de hojarasca
    this.tipoControl = datos.tipoControl;       // cultural, biologico, quimico o mixto
    this.producto = datos.producto;             // nombre comercial (opcional si es cultural)
    this.ingredienteActivo = datos.ingredienteActivo;
    this.registroAgrocalidad = datos.registroAgrocalidad;
    this.dosis = datos.dosis;                   // tal como dice la etiqueta
    this.carenciaDias = datos.carenciaDias;     // días entre la última aplicación y la cosecha
    this.reingresoHoras = datos.reingresoHoras; // horas antes de volver a entrar al lote
    this.epp = datos.epp;                       // equipo de protección personal
    this.fechaInicio = datos.fechaInicio;       // 'AAAA-MM-DD'
    this.fechaFin = datos.fechaFin;
    this.estado = datos.estado;
    this.numEvaluaciones = datos.numEvaluaciones; // cantidad de seguimientos registrados
  }

  estaActivo() {
    return this.estado === 'activo';
  }

  /** Valida los datos del plan (crear o editar) y los devuelve limpios. */
  static validar({
    objetivo, acciones, tipoControl = 'cultural', producto, ingredienteActivo, registroAgrocalidad,
    dosis, carenciaDias, reingresoHoras, epp, fechaInicio, fechaFin,
  } = {}) {
    const errores = [];
    const tipo = texto(tipoControl) || 'cultural';
    const carencia = enteroOpcional(carenciaDias);
    const reingreso = enteroOpcional(reingresoHoras);

    if (texto(objetivo).length < 5) {
      errores.push({ campo: 'objetivo', mensaje: 'Describa el objetivo del tratamiento (mínimo 5 caracteres).' });
    }
    if (texto(acciones).length < 5) {
      errores.push({ campo: 'acciones', mensaje: 'Describa las acciones a realizar (mínimo 5 caracteres).' });
    }
    if (!TIPOS_CONTROL.includes(tipo)) {
      errores.push({ campo: 'tipoControl', mensaje: 'El tipo de control debe ser cultural, biológico, químico o mixto.' });
    }
    if (texto(producto).length > 120) {
      errores.push({ campo: 'producto', mensaje: 'El producto no puede superar 120 caracteres.' });
    }
    if (texto(ingredienteActivo).length > 120) {
      errores.push({ campo: 'ingredienteActivo', mensaje: 'El ingrediente activo no puede superar 120 caracteres.' });
    }
    if (texto(registroAgrocalidad).length > 40) {
      errores.push({ campo: 'registroAgrocalidad', mensaje: 'El número de registro no puede superar 40 caracteres.' });
    }
    if (texto(dosis).length > 80) {
      errores.push({ campo: 'dosis', mensaje: 'La dosis no puede superar 80 caracteres.' });
    }
    if (Number.isNaN(carencia)) {
      errores.push({ campo: 'carenciaDias', mensaje: 'El periodo de carencia debe ser un número entero de días.' });
    }
    if (Number.isNaN(reingreso)) {
      errores.push({ campo: 'reingresoHoras', mensaje: 'El periodo de reingreso debe ser un número entero de horas.' });
    }
    // Con plaguicida, los datos de la etiqueta y del registro son obligatorios.
    if (CON_PLAGUICIDA.includes(tipo)) {
      const obligatorios = [
        ['producto', producto, 'Indique el nombre comercial del producto.'],
        ['ingredienteActivo', ingredienteActivo, 'Indique el ingrediente activo.'],
        ['registroAgrocalidad', registroAgrocalidad, 'Indique el número de registro del producto en Agrocalidad.'],
        ['dosis', dosis, 'Indique la dosis tal como aparece en la etiqueta.'],
      ];
      for (const [campo, valor, mensaje] of obligatorios) {
        if (texto(valor) === '') errores.push({ campo, mensaje });
      }
      if (carencia === null) {
        errores.push({ campo: 'carenciaDias', mensaje: 'Indique el periodo de carencia (días antes de la cosecha) que dice la etiqueta.' });
      }
    }
    if (!esFechaValida(texto(fechaInicio))) {
      errores.push({ campo: 'fechaInicio', mensaje: 'Ingrese la fecha de inicio con el formato AAAA-MM-DD.' });
    }
    if (texto(fechaFin) !== '') {
      if (!esFechaValida(texto(fechaFin))) {
        errores.push({ campo: 'fechaFin', mensaje: 'La fecha de fin debe tener el formato AAAA-MM-DD.' });
      } else if (esFechaValida(texto(fechaInicio)) && texto(fechaFin) < texto(fechaInicio)) {
        // Con el formato AAAA-MM-DD, comparar como texto equivale a comparar fechas.
        errores.push({ campo: 'fechaFin', mensaje: 'La fecha de fin no puede ser anterior a la de inicio.' });
      }
    }

    if (errores.length > 0) {
      throw new AppError('Los datos del tratamiento no son válidos.', 422, errores);
    }

    return {
      objetivo: texto(objetivo),
      acciones: texto(acciones),
      tipoControl: tipo,
      producto: texto(producto) || null,
      ingredienteActivo: texto(ingredienteActivo) || null,
      registroAgrocalidad: texto(registroAgrocalidad) || null,
      dosis: texto(dosis) || null,
      carenciaDias: carencia,
      reingresoHoras: reingreso,
      epp: texto(epp) || null,
      fechaInicio: texto(fechaInicio),
      fechaFin: texto(fechaFin) || null,
    };
  }
}

Tratamiento.TIPOS_CONTROL = TIPOS_CONTROL;

module.exports = Tratamiento;
