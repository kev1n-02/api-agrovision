// =====================================================================
// CAPA APPLICATION · Caso de uso: datos del panel de inicio
// El productor ve solo sus fincas; técnico y administrador, todas.
// El administrador además ve cuántos usuarios hay por rol.
// También arma la serie de diagnósticos en el tiempo (para el gráfico) y
// las alertas de riesgo por clima de las últimas 48 horas.
// =====================================================================
const AppError = require('../../../shared/errors/AppError');
const {
  DIAS_PENDIENTE, DIAS_SIN_SEGUIMIENTO, HORAS_RIESGO, enfermedadMasFrecuente, armarAlertas, detectarRiesgos,
} = require('../domain/alertas');
const { buscarPeriodos } = require('../../clima/domain/analisisClima');

class ObtenerPanel {
  /**
   * @param {import('../domain/PanelRepository')} panelRepository
   * @param {import('../../clima/domain/UmbralRepository')} umbralRepository
   */
  constructor(panelRepository, umbralRepository) {
    this.panelRepository = panelRepository;
    this.umbralRepository = umbralRepository;
  }

  /**
   * @param {{ id: number, rol: string }} actor
   * @param {number|string} dias  Periodo de las estadísticas (por defecto 30)
   */
  async ejecutar(actor, dias = 30) {
    const periodo = Number(dias);
    if (!Number.isInteger(periodo) || periodo < 1 || periodo > 365) {
      throw new AppError('El periodo debe ser un número de días entre 1 y 365.', 400);
    }
    const duenoId = actor.rol === 'PRODUCTOR' ? actor.id : null;
    const repo = this.panelRepository;

    // Las consultas no dependen entre sí: se lanzan a la vez para responder más rápido.
    // Hasta 31 días, el gráfico va por día; con más, por semana.
    const unidad = periodo <= 31 ? 'day' : 'week';
    const [contadores, distribucion, ultimos, pendientes, noConcluyentes, sinSeguimiento, enElTiempo, recientes, umbrales] = await Promise.all([
      repo.contadores(duenoId, periodo),
      repo.distribucionPorEnfermedad(duenoId, periodo),
      repo.ultimosDiagnosticos(duenoId, 5),
      repo.pendientesAntiguos(duenoId, DIAS_PENDIENTE),
      repo.noConcluyentes(duenoId, periodo),
      repo.tratamientosSinSeguimiento(duenoId, DIAS_SIN_SEGUIMIENTO),
      repo.diagnosticosEnElTiempo(duenoId, periodo, unidad),
      repo.medicionesRecientes(duenoId, HORAS_RIESGO),
      this.umbralRepository.listar(),
    ]);
    const riesgos = detectarRiesgos(recientes, umbrales, buscarPeriodos);
    // Clima actual: la última lectura de sus sensores, si tiene menos de 6 horas
    const ultima = recientes.reduce((m, x) => (!m || x.fecha > m.fecha ? x : m), null);
    const seisHorasAtras = Date.now() - 6 * 3600 * 1000;
    const climaActual = ultima && Date.parse(ultima.fecha.replace(' ', 'T')) >= seisHorasAtras ? ultima : null;

    const panel = {
      rol: actor.rol,
      periodoDias: periodo,
      tarjetas: {
        ...contadores,
        enfermedadMasFrecuente: enfermedadMasFrecuente(distribucion),
      },
      distribucion,
      climaActual,   // { parcela, finca, fecha, temperatura, humedad } o null
      enElTiempo: { unidad: unidad === 'day' ? 'dia' : 'semana', puntos: enElTiempo },
      ultimosDiagnosticos: ultimos,
      alertas: armarAlertas({ pendientesAntiguos: pendientes, noConcluyentes, tratamientosSinSeguimiento: sinSeguimiento, riesgos }),
    };

    // El productor no gestiona borradores de informes.
    if (actor.rol === 'PRODUCTOR') {
      delete panel.tarjetas.informesBorrador;
    }
    if (actor.rol === 'ADMINISTRADOR') {
      panel.usuariosPorRol = await repo.usuariosPorRol();
    }
    return panel;
  }
}

module.exports = ObtenerPanel;
