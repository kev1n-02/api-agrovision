// =====================================================================
// CAPA DOMAIN · Secciones nuevas del informe (versión 2)
// El informe se organiza en 8 secciones:
//   1. Identificación           5. Tratamiento
//   2. Diagnóstico              6. Propuesta de estudio
//   3. Clima                    7. Dictamen y firma del técnico
//   4. Resumen del diagnóstico  8. Referencias (APA 7)
// Funciones puras: reciben datos ya consultados y arman cada parte.
// =====================================================================
const AppError = require('../../../shared/errors/AppError');

const redondear = (n, d = 1) => (n === null || n === undefined ? null : Math.round(n * 10 ** d) / 10 ** d);
const texto = (valor) => (valor === undefined || valor === null ? '' : String(valor).trim());

/**
 * Sección 4: ficha de cada enfermedad diagnosticada, con sus fuentes.
 * Todo el texto viene de la biblioteca agronómica (literatura citada).
 */
function fichaEnfermedad(enfermedad, referencias) {
  return {
    enfermedadId: enfermedad.id,
    enfermedad: enfermedad.nombre,
    codigo: enfermedad.codigo,
    agenteCausal: enfermedad.agenteCausal,
    sintomas: enfermedad.descripcion,
    condiciones: enfermedad.condicionesFavorables,
    // En el texto se cita así: (Thapa et al., 2020; MacHardy y Gadoury, 1989)
    fuentes: referencias.map((r) => r.citaCorta),
    referenciaIds: referencias.map((r) => r.id),
  };
}

/**
 * Sección 3: promedio de temperatura y humedad por día, para el gráfico.
 * @param {Array<{ fecha: string, temperatura: number|null, humedad: number|null }>} mediciones
 */
function serieClimaDiaria(mediciones) {
  const dias = new Map();
  for (const m of mediciones) {
    const dia = m.fecha.slice(0, 10);
    if (!dias.has(dia)) dias.set(dia, { t: [], h: [] });
    if (m.temperatura !== null) dias.get(dia).t.push(m.temperatura);
    if (m.humedad !== null) dias.get(dia).h.push(m.humedad);
  }
  const promedio = (lista) => (lista.length ? redondear(lista.reduce((a, b) => a + b, 0) / lista.length) : null);
  return [...dias.entries()]
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([fecha, v]) => ({
      fecha,
      temperatura: promedio(v.t),
      temperaturaMin: v.t.length ? Math.min(...v.t) : null,
      temperaturaMax: v.t.length ? Math.max(...v.t) : null,
      humedad: promedio(v.h),
    }));
}

/**
 * Sección 8: lista de referencias sin repetir, en orden alfabético
 * (como pide APA 7). Cada una con su cita completa y su enlace.
 * @param {Array} referencias  Entidades Referencia (pueden venir repetidas)
 */
function bibliografia(referencias) {
  const unicas = new Map();
  for (const r of referencias) {
    if (r && !unicas.has(r.id)) {
      unicas.set(r.id, {
        id: r.id, citaCorta: r.citaCorta, citaApa: r.citaApa, enlace: r.enlace, tipo: r.tipo, revisadaPares: r.revisadaPares,
      });
    }
  }
  return [...unicas.values()].sort((a, b) => a.citaApa.localeCompare(b.citaApa, 'es', { sensitivity: 'base' }));
}

/**
 * Valida el dictamen del técnico (sección 7) y su aporte al tratamiento (sección 5).
 * El dictamen es obligatorio para emitir; el aporte es opcional.
 */
function validarDictamen(datos = {}) {
  const errores = [];
  const dictamen = texto(datos.dictamen);
  const aporte = texto(datos.aporteTratamiento);
  if (dictamen.length < 20 || dictamen.length > 3000) {
    errores.push({ campo: 'dictamen', mensaje: 'El dictamen debe tener entre 20 y 3000 caracteres.' });
  }
  if (aporte.length > 2000) {
    errores.push({ campo: 'aporteTratamiento', mensaje: 'El aporte al tratamiento no puede superar 2000 caracteres.' });
  }
  if (errores.length) throw new AppError('Revise el dictamen.', 422, errores);
  return { dictamen, aporteTratamiento: aporte || null };
}

module.exports = { fichaEnfermedad, serieClimaDiaria, bibliografia, validarDictamen };
