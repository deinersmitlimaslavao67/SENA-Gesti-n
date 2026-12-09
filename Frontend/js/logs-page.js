/**
 * ============================================================================
 * LOGS-PAGE.JS — Controlador de Logs de Actividad (logs.html)
 * ============================================================================
 * Requiere: config.js, api.js, logger.js, ui.js
 */

async function initLogsPage() {
  mountSidebar("logs");

  const tableBody = document.getElementById("logs-table-body");
  const countPill = document.getElementById("logs-count");
  const searchInput = document.getElementById("logs-search-input");
  const methodFilter = document.getElementById("logs-filter-method");
  const moduleFilter = document.getElementById("logs-filter-module");
  const statusFilter = document.getElementById("logs-filter-status");
  const refreshBtn = document.getElementById("logs-refresh-btn");
  const exportBtn = document.getElementById("logs-export-btn");
  const clearBtn = document.getElementById("logs-clear-btn");

  const statTotal = document.getElementById("logs-stat-total");
  const stat2xx = document.getElementById("logs-stat-2xx");
  const stat4xx = document.getElementById("logs-stat-4xx");
  const statErr = document.getElementById("logs-stat-err");

  let allLogs = [];

  function updateSummaryStats() {
    const total = allLogs.length;
    const okCount = allLogs.filter(
      (l) => l.status >= 200 && l.status < 300,
    ).length;
    const warnCount = allLogs.filter(
      (l) => l.status >= 400 && l.status < 500,
    ).length;
    const errCount = allLogs.filter(
      (l) => !l.status || l.status >= 500,
    ).length;

    if (statTotal) statTotal.textContent = total;
    if (stat2xx) stat2xx.textContent = okCount;
    if (stat4xx) stat4xx.textContent = warnCount;
    if (statErr) statErr.textContent = errCount;
  }

  function renderLogsTable() {
    const query = (searchInput ? searchInput.value : "").trim().toLowerCase();
    const methodVal = methodFilter ? methodFilter.value : "";
    const moduleVal = moduleFilter ? moduleFilter.value : "";
    const statusVal = statusFilter ? statusFilter.value : "";

    const filtered = allLogs.filter((log) => {
      if (methodVal && (log.metodo || "").toUpperCase() !== methodVal) {
        return false;
      }
      if (moduleVal && (log.modulo || "") !== moduleVal) {
        return false;
      }
      if (statusVal) {
        const s = Number(log.status);
        if (statusVal === "2xx" && !(s >= 200 && s < 300)) return false;
        if (statusVal === "201" && s !== 201) return false;
        if (statusVal === "4xx" && !(s >= 400 && s < 500)) return false;
        if (statusVal === "5xx" && !(!log.status || s >= 500)) return false;
      }
      if (query) {
        const haystack =
          `${log.fechaHora || ""} ${log.modulo || ""} ${log.metodo || ""} ${log.status || ""} ${log.statusText || ""} ${log.endpoint || ""} ${log.mensaje || ""}`.toLowerCase();
        if (!haystack.includes(query)) return false;
      }
      return true;
    });

    if (countPill) {
      countPill.textContent = `${filtered.length} ${filtered.length === 1 ? "evento" : "eventos"}`;
    }

    if (filtered.length === 0) {
      tableBody.innerHTML = `
        <tr>
          <td colspan="6">
            <div class="empty-state">
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5"><circle cx="12" cy="12" r="10"/><polyline points="12 6 12 12 16 14"/></svg>
              <h3>${allLogs.length === 0 ? "Aún no hay logs registrados" : "Sin resultados para los filtros aplicados"}</h3>
              <p>${allLogs.length === 0 ? "Realiza consultas, registros, ediciones o eliminaciones en cualquier módulo para ver la actividad aquí." : "Prueba cambiando el método, módulo, estado o término de búsqueda."}</p>
            </div>
          </td>
        </tr>
      `;
      return;
    }

    tableBody.innerHTML = filtered
      .map((log) => {
        const method = (log.metodo || "HTTP").toUpperCase();
        const methodClass = log.status
          ? `method-${method.toLowerCase()}`
          : "method-error";
        const statusClass = getHttpStatusClass(log.status);
        const statusLabel =
          log.statusText || formatHttpStatus(log.status, "");
        return `
          <tr>
            <td><span class="log-timestamp">${escapeHtml(log.fechaHora || log.timestamp || "—")}</span></td>
            <td><span class="log-module-badge">${escapeHtml(log.modulo || "general")}</span></td>
            <td><span class="http-method-badge ${methodClass}">${escapeHtml(method)}</span></td>
            <td><span class="http-status-badge ${statusClass}">${escapeHtml(statusLabel)}</span></td>
            <td><span class="http-endpoint">${escapeHtml(log.endpoint || "—")}</span></td>
            <td>${escapeHtml(log.mensaje || "—")}</td>
          </tr>
        `;
      })
      .join("");
    if (typeof applyMobileTableLabels === "function") {
      applyMobileTableLabels(tableBody);
    }
  }

  async function refreshLogs() {
    if (allLogs.length === 0 && typeof renderTableSkeleton === "function") {
      renderTableSkeleton(tableBody, 6, 4);
    }
    const { logs, serverOnline } = await activityLogger.loadAll();
    allLogs = logs;
    setApiStatus(serverOnline);
    updateSummaryStats();
    renderLogsTable();
  }

  if (searchInput) searchInput.addEventListener("input", renderLogsTable);
  if (methodFilter) methodFilter.addEventListener("change", renderLogsTable);
  if (moduleFilter) moduleFilter.addEventListener("change", renderLogsTable);
  if (statusFilter) statusFilter.addEventListener("change", renderLogsTable);

  if (refreshBtn) {
    refreshBtn.addEventListener("click", async () => {
      await refreshLogs();
      showToast("Logs de actividad actualizados.", "info");
    });
  }

  if (exportBtn) {
    exportBtn.addEventListener("click", () => {
      const blob = new Blob([JSON.stringify(allLogs, null, 2)], {
        type: "application/json",
      });
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `logs-actividad-${new Date().toISOString().slice(0, 10)}.json`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
      showToast("Historial de logs exportado en JSON.", "success");
    });
  }

  if (clearBtn) {
    clearBtn.addEventListener("click", async () => {
      const confirmed = await showConfirmModal(
        "Limpiar logs de actividad",
        "¿Deseas eliminar todo el historial de logs registrados? Esta acción no se puede deshacer.",
      );
      if (!confirmed) return;
      await activityLogger.clearAll();
      await refreshLogs();
      showToast("Historial de logs limpiado correctamente.", "info");
    });
  }

  window.addEventListener("storage", (e) => {
    if (e.key === ACTIVITY_LOGS_STORAGE_KEY) {
      refreshLogs();
    }
  });

  await refreshLogs();
}
