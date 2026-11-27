// =====================================================================
// CAPA DOMAIN · Reglas del panel de inicio
// Funciones puras: convierten los datos consultados en alertas y en la
// enfermedad más frecuente.
// =====================================================================

// Un diagnóstico pendiente más de 7 días necesita atención del técnico.
const DIAS_PENDIENTE = 7;
// Un tratamiento activo sin evaluación en 14 días no se está siguiendo.
const DIAS_SIN_SEGUIMIENTO = 14;
// La alerta de riesgo revisa el clima de las últimas 48 horas.
const HORAS_RIESGO = 48;

const decimal = (n) => Number(n).toLocaleString('es-EC', { maximumFractionDigits: 1 });

/**
 * Enfermedad con más casos en el periodo, sin contar "hoja sana".
 * @param {Array<{ enfermedad: string, esSana: boolean, casos: number }>} distribucion
 */
function enfermedadMasFrecuente(distribucion) {
  const enfermas = distribucion.filter((d) => !d.esSana);
  return enfermas.length ? { enfermedad: enfermas[0].enfermedad, casos: enfermas[0].casos } : null;
}

/**
 * Arma la lista de alertas. Cada alerta indica a qué registro llevar al
 * usuario (enlace), para que el front pueda abrirlo con un clic.
 */
function armarAlertas({ pendientesAntiguos, noConcluyentes, tratamientosSinSeguimiento, riesgos = [] }) {
  const alertas = [];

  // Primero los riesgos por clima: avisan ANTES de que aparezcan síntomas.
  for (const r of riesgos) {
    const fuente = r.referencia ? ` según ${r.referencia}` : '';
    alertas.push({
      tipo: 'riesgo_clima',
      nivel: 'riesgo',
      mensaje: `Riesgo de ${r.enfermedad.toLowerCase()} en ${r.parcela} · ${r.finca}: en las últimas ${HORAS_RIESGO} h hubo `
        + `${decimal(r.horas)} h con el clima que la favorece${fuente}. Revise las hojas jóvenes.`,
      enlace: { recurso: 'parcela', id: r.parcelaId, fincaId: r.fincaId },
    });
  }

  for (const d of pendientesAntiguos) {
    alertas.push({
      tipo: 'diagnostico_sin_revisar',
      nivel: 'advertencia',
      mensaje: `Diagnóstico #${d.id} (${d.enfermedad}, ${d.parcela} · ${d.finca}) sin revisar desde hace ${d.dias} días.`,
      enlace: { recurso: 'diagnostico', id: d.id },
    });
  }

  for (const d of noConcluyentes) {
    alertas.push({
      tipo: 'diagnostico_no_concluyente',
      nivel: 'informacion',
      mensaje: `Diagnóstico #${d.id} (${d.parcela} · ${d.finca}) no es concluyente: conviene tomar otra foto o revisarlo.`,
      enlace: { recurso: 'diagnostico', id: d.id },
    });
  }

  for (const t of tratamientosSinSeguimiento) {
    alertas.push({
      tipo: 'tratamiento_sin_seguimiento',
      nivel: 'advertencia',
      mensaje: `Tratamiento #${t.id} (${t.enfermedad}, ${t.parcela} · ${t.finca}) sin evaluación desde hace ${t.dias} días.`,
      enlace: { recurso: 'tratamiento', id: t.id },
    });
  }

  return alertas;
}

/**
 * Riesgos por clima: agrupa las mediciones por parcela y revisa, para cada
 * umbral, si hubo un periodo continuo con condiciones favorables.
 * @param {Array} mediciones  De medicionesRecientes(), ordenadas por parcela y fecha
 * @param {Array} umbrales    Umbrales de clima (entidades con el método cumple)
 * @param {Function} buscarPeriodos  La función del análisis de clima
 */
function detectarRiesgos(mediciones, umbrales, buscarPeriodos) {
  const porParcela = new Map();
  for (const m of mediciones) {
    if (!porParcela.has(m.parcelaId)) porParcela.set(m.parcelaId, []);
    porParcela.get(m.parcelaId).push(m);
  }
  const riesgos = [];
  for (const lista of porParcela.values()) {
    for (const umbral of umbrales) {
      const periodos = buscarPeriodos(lista, umbral);
      if (periodos.length === 0) continue;
      riesgos.push({
        parcelaId: lista[0].parcelaId,
        parcela: lista[0].parcela,
        fincaId: lista[0].fincaId,
        finca: lista[0].finca,
        enfermedad: umbral.enfermedad,
        codigo: umbral.codigo,
        horas: periodos.reduce((total, p) => total + p.horas, 0),
        referencia: umbral.referencia ? umbral.referencia.citaCorta : null,
      });
    }
  }
  return riesgos;
}

module.exports = { DIAS_PENDIENTE, DIAS_SIN_SEGUIMIENTO, HORAS_RIESGO, enfermedadMasFrecuente, armarAlertas, detectarRiesgos };
