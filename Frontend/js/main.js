/**
 * ============================================================================
 * MAIN.JS — Punto de entrada y auto-inicialización de páginas
 * ============================================================================
 * Lee `data-page` del <body> y ejecuta el controlador correspondiente.
 */

document.addEventListener("DOMContentLoaded", () => {
  const page = document.body.dataset.page;

  if (page === "dashboard" && typeof initDashboard === "function") {
    initDashboard();
  } else if (page === "logs" && typeof initLogsPage === "function") {
    initLogsPage();
  } else if (
    page &&
    typeof ENTITY_CONFIGS !== "undefined" &&
    ENTITY_CONFIGS[page] &&
    typeof initEntityPage === "function"
  ) {
    initEntityPage(page);
  }
});
