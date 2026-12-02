/**
 * ============================================================================
 * DASHBOARD.JS — Controlador del Panel General (index.html)
 * ============================================================================
 * Requiere: config.js, api.js, logger.js, ui.js
 */

async function initDashboard() {
  mountSidebar("dashboard");

  const entities = [
    "programas",
    "aprendices",
    "instructores",
    "cursos",
    "matriculas",
    "calificaciones",
  ];

  async function loadDashboard() {
    try {
      const responses = await Promise.all(entities.map((e) => api.getAll(e)));
      setApiStatus(true);

      let totalRecords = 0;
      entities.forEach((entity, idx) => {
        const list = (responses[idx] && responses[idx].data) || [];
        totalRecords += list.length;
        const el = document.getElementById(`count-${entity}`);
        if (el) el.textContent = list.length;
      });

      const totalEl = document.getElementById("total-records");
      if (totalEl) totalEl.textContent = `${totalRecords} registros totales`;

      const calificaciones = (responses[5] && responses[5].data) || [];
      const avgEl = document.getElementById("avg-nota");
      if (avgEl) {
        if (calificaciones.length > 0) {
          const sum = calificaciones.reduce(
            (acc, c) => acc + (Number(c.nota) || 0),
            0,
          );
          avgEl.textContent = (sum / calificaciones.length).toFixed(2);
        } else {
          avgEl.textContent = "—";
        }
      }

      const firstRes = responses[0];
      showHttpFeedback({
        method: firstRes.method,
        status: firstRes.status,
        statusText: firstRes.statusText,
        endpoint: `/${entities.length} módulos`,
        message: `Consulta general completada (${totalRecords} registros en ${entities.length} módulos).`,
      });
    } catch (err) {
      console.error(err);
      setApiStatus(false);
      reportHttpError(err, "GET", "/dashboard", "consultar el panel general");
    }
  }

  registerHttpRefreshHandler(loadDashboard);
  await loadDashboard();
}
