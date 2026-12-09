/**
 * ============================================================================
 * UI.JS — Helpers de interfaz, retroalimentación HTTP, modal y sidebar
 * ============================================================================
 * Requiere: config.js, api.js, logger.js
 */

/**
 * Escapa caracteres especiales de HTML (&, <, >, ", ') para evitar inyección XSS
 * cuando insertamos datos del usuario dentro de `innerHTML`.
 */
function escapeHtml(value) {
  if (value === null || value === undefined) return "";
  return String(value)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

/**
 * Normaliza los IDs obtenidos de <select> (que siempre llegan como string en HTML).
 * - Si está vacío, devuelve "".
 * - Si contiene solo dígitos (ej. "1"), lo convierte a número (1).
 * - Si es alfanumérico (como los IDs generados por json-server v1), lo conserva como string.
 */
function parseIdValue(val) {
  if (val === "" || val === null || val === undefined) return "";
  return /^\d+$/.test(String(val)) ? Number(val) : String(val);
}

/**
 * Determina la clase semántica de estilo a partir del código HTTP real.
 */
function getHttpStatusClass(status) {
  if (!status) return "status-error";
  if (status === 201) return "status-201";
  if (status >= 200 && status < 300) return "status-2xx";
  if (status >= 400 && status < 500) return "status-4xx";
  return "status-5xx";
}

function getToastTypeFromStatus(status) {
  if (!status) return "error";
  if (status === 201) return "created";
  if (status >= 200 && status < 300) return "success";
  if (status >= 400 && status < 500) return "warning";
  return "error";
}

/**
 * Muestra una notificación flotante temporal (toast) en la esquina inferior derecha.
 * Soporta mensajes simples o retroalimentación HTTP con método, código y endpoint.
 */
function showToast(message, type = "success", httpMeta = null) {
  let container = document.getElementById("toast-container");
  if (!container) {
    container = document.createElement("div");
    container.id = "toast-container";
    container.className = "toast-container";
    document.body.appendChild(container);
  }

  const toast = document.createElement("div");
  toast.className = `toast ${type}`;

  if (httpMeta) {
    const method = (httpMeta.method || "HTTP").toUpperCase();
    const methodClass = httpMeta.status
      ? `method-${method.toLowerCase()}`
      : "method-error";
    const statusClass = getHttpStatusClass(httpMeta.status);
    const statusLabel = formatHttpStatus(httpMeta.status, httpMeta.statusText);
    const endpointHtml = httpMeta.endpoint
      ? `<span class="toast-http-endpoint">${escapeHtml(httpMeta.endpoint)}</span>`
      : "";

    toast.innerHTML = `
      <div class="toast-http-header">
        <span class="http-method-badge ${methodClass}">${escapeHtml(method)}</span>
        <span class="http-status-badge ${statusClass}">${escapeHtml(statusLabel)}</span>
        ${endpointHtml}
      </div>
      <div class="toast-message">${escapeHtml(message)}</div>
    `;
  } else {
    const msgEl = document.createElement("div");
    msgEl.className = "toast-message";
    msgEl.textContent = message;
    toast.appendChild(msgEl);
  }

  container.appendChild(toast);

  const duration = httpMeta ? 4200 : 3200;
  setTimeout(() => {
    toast.style.opacity = "0";
    toast.style.transform = "translateY(8px)";
    toast.style.transition = "opacity 200ms, transform 200ms";
    setTimeout(() => toast.remove(), 220);
  }, duration);
}

// Callback opcional de recarga (GET) registrado por la página activa
let activeHttpRefreshHandler = null;

function registerHttpRefreshHandler(handler) {
  activeHttpRefreshHandler = handler;
}

/**
 * Ejecuta una consulta GET segura hacia un recurso inexistente para demostrar
 * una respuesta 404 Not Found real del servidor sin modificar datos ni bloquearlo.
 */
async function simulateSafe404(triggerBtn = null) {
  const page = document.body.dataset.page;
  const targetEntity =
    page && typeof ENTITY_CONFIGS !== "undefined" && ENTITY_CONFIGS[page]
      ? page
      : "programas";
  const fakeId = "recurso-inexistente-404";

  if (triggerBtn) triggerBtn.disabled = true;
  try {
    await api.getById(targetEntity, fakeId);
  } catch (err) {
    if (err instanceof ApiError) {
      setApiStatus(true);
      showHttpFeedback({
        method: err.method || "GET",
        status: err.status,
        statusText: err.statusText,
        endpoint: err.endpoint,
        message: `Simulación segura de error ${formatHttpStatus(err.status, err.statusText)}: el recurso solicitado no existe.`,
      });
    } else {
      setApiStatus(false);
      reportHttpError(
        err,
        "GET",
        `/${targetEntity}/${fakeId}`,
        "simular error 404",
      );
    }
  } finally {
    if (triggerBtn) triggerBtn.disabled = false;
  }
}

/**
 * Resuelve la ruta relativa correcta entre `Frontend/index.html` y `Frontend/Modules/*.html`.
 */
function resolvePageHref(pageKey, fileName) {
  const inModules = document.body.dataset.page !== "dashboard";
  if (pageKey === "dashboard") {
    return inModules ? "../index.html" : "index.html";
  }
  return inModules ? fileName : `Modules/${fileName}`;
}

/**
 * Muestra y actualiza la barra dinámica de retroalimentación HTTP en la interfaz
 * de cualquier módulo, junto con la notificación toast correspondiente y el
 * registro automático en el log de actividad.
 */
function showHttpFeedback({
  method,
  status = null,
  statusText = "",
  endpoint = "",
  message = "",
  showToastNotification = true,
  recordLog = true,
}) {
  const upperMethod = (method || "HTTP").toUpperCase();
  const statusClass = getHttpStatusClass(status);
  const methodClass = status
    ? `method-${upperMethod.toLowerCase()}`
    : "method-error";
  const statusLabel = formatHttpStatus(status, statusText);
  const timeStr = new Date().toLocaleTimeString("es-CO", {
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
    hour12: false,
  });

  if (recordLog) {
    activityLogger.record({
      method: upperMethod,
      status,
      statusText,
      endpoint,
      message,
    });
  }

  let banner = document.getElementById("http-feedback-banner");
  if (!banner) {
    const pageBody = document.querySelector(".page-body");
    if (pageBody) {
      banner = document.createElement("div");
      banner.id = "http-feedback-banner";
      banner.className = "http-feedback-banner";
      banner.setAttribute("role", "status");
      banner.setAttribute("aria-live", "polite");
      const offlineBanner = document.getElementById("offline-banner");
      if (offlineBanner && offlineBanner.parentNode === pageBody) {
        offlineBanner.insertAdjacentElement("afterend", banner);
      } else {
        pageBody.prepend(banner);
      }
    }
  }

  if (banner) {
    banner.className = `http-feedback-banner visible ${statusClass}`;
    const refreshBtnHtml = activeHttpRefreshHandler
      ? `<button type="button" class="http-refresh-btn" id="http-refresh-btn" title="Ejecutar consulta GET al servidor">
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><polyline points="23 4 23 10 17 10"/><path d="M20.49 15a9 9 0 1 1-2.12-9.36L23 10"/></svg>
          <span>Consultar (GET)</span>
        </button>`
      : "";
    const test404BtnHtml =
      document.body.dataset.page !== "logs"
        ? `<button type="button" class="http-test-404-btn" id="http-test-404-btn" title="Realizar una consulta GET segura a un recurso inexistente (404 Not Found)">
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="12" cy="12" r="10"/><line x1="12" y1="8" x2="12" y2="12"/><line x1="12" y1="16" x2="12.01" y2="16"/></svg>
            <span>Simular 404</span>
          </button>`
        : "";
    const logsLinkHtml =
      document.body.dataset.page !== "logs"
        ? `<a href="${resolvePageHref("logs", "logs.html")}" class="http-logs-link" title="Ver historial completo de logs">Ver logs</a>`
        : "";

    banner.innerHTML = `
      <div class="http-feedback-main">
        <span class="http-method-badge ${methodClass}">${escapeHtml(upperMethod)}</span>
        <span class="http-status-badge ${statusClass}">${escapeHtml(statusLabel)}</span>
        <span class="http-feedback-message">${escapeHtml(message)}</span>
      </div>
      <div class="http-feedback-meta">
        ${endpoint ? `<span class="http-endpoint">${escapeHtml(endpoint)}</span>` : ""}
        <span class="http-time">${escapeHtml(timeStr)}</span>
        ${refreshBtnHtml}
        ${test404BtnHtml}
        ${logsLinkHtml}
      </div>
    `;

    void banner.offsetWidth;
    banner.classList.add("pulse");

    const refreshBtn = banner.querySelector("#http-refresh-btn");
    if (refreshBtn && activeHttpRefreshHandler) {
      refreshBtn.addEventListener("click", () => activeHttpRefreshHandler());
    }
    const test404Btn = banner.querySelector("#http-test-404-btn");
    if (test404Btn) {
      test404Btn.addEventListener("click", () => simulateSafe404(test404Btn));
    }
  }

  if (showToastNotification) {
    showToast(message, getToastTypeFromStatus(status), {
      method: upperMethod,
      status,
      statusText,
      endpoint,
    });
  }
}

/**
 * Construye un mensaje dinámico en español según el error capturado (HTTP o red).
 */
function reportHttpError(err, fallbackMethod, fallbackEndpoint, actionLabel) {
  if (err instanceof ApiError) {
    const statusLabel = formatHttpStatus(err.status, err.statusText);
    showHttpFeedback({
      method: err.method || fallbackMethod,
      status: err.status,
      statusText: err.statusText,
      endpoint: err.endpoint || fallbackEndpoint,
      message: `No se pudo ${actionLabel}: el servidor respondió ${statusLabel}.`,
    });
    return;
  }

  showHttpFeedback({
    method: fallbackMethod,
    status: null,
    statusText: "Sin conexión",
    endpoint: fallbackEndpoint,
    message: `No se pudo ${actionLabel}: sin conexión con JSON Server en localhost:3000.`,
  });
}

/**
 * Muestra un modal de confirmación personalizado (reemplazo visual de window.confirm)
 * y devuelve una Promesa que se resuelve en `true` (confirmó) o `false` (canceló).
 */
function showConfirmModal(title, message) {
  return new Promise((resolve) => {
    let backdrop = document.getElementById("confirm-modal");
    if (!backdrop) {
      backdrop = document.createElement("div");
      backdrop.id = "confirm-modal";
      backdrop.className = "modal-backdrop";
      backdrop.innerHTML = `
        <div class="modal-dialog" role="dialog" aria-modal="true">
          <h3 class="modal-title" id="modal-title"></h3>
          <p class="modal-message" id="modal-message"></p>
          <div class="modal-actions">
            <button type="button" class="btn btn-secondary" id="modal-cancel">Cancelar</button>
            <button type="button" class="btn btn-danger" id="modal-confirm">Eliminar</button>
          </div>
        </div>
      `;
      document.body.appendChild(backdrop);
    }

    backdrop.querySelector("#modal-title").textContent = title;
    backdrop.querySelector("#modal-message").textContent = message;
    backdrop.classList.add("open");

    const cleanup = (result) => {
      backdrop.classList.remove("open");
      cancelBtn.removeEventListener("click", onCancel);
      confirmBtn.removeEventListener("click", onConfirm);
      backdrop.removeEventListener("click", onBackdrop);
      document.removeEventListener("keydown", onKeyDown);
      resolve(result);
    };

    const cancelBtn = backdrop.querySelector("#modal-cancel");
    const confirmBtn = backdrop.querySelector("#modal-confirm");
    const onCancel = () => cleanup(false);
    const onConfirm = () => cleanup(true);
    const onBackdrop = (e) => {
      if (e.target === backdrop) cleanup(false);
    };
    const onKeyDown = (e) => {
      if (e.key === "Escape") cleanup(false);
    };

    cancelBtn.addEventListener("click", onCancel);
    confirmBtn.addEventListener("click", onConfirm);
    backdrop.addEventListener("click", onBackdrop);
    document.addEventListener("keydown", onKeyDown);
  });
}

/**
 * Actualiza visualmente el estado de conexión con JSON Server.
 */
function setApiStatus(isOnline) {
  const dot = document.getElementById("api-status-dot");
  const text = document.getElementById("api-status-text");
  const banner = document.getElementById("offline-banner");

  if (dot) {
    dot.classList.toggle("online", isOnline);
    dot.classList.toggle("offline", !isOnline);
  }
  if (text) {
    text.textContent = isOnline
      ? "JSON Server conectado"
      : "Servidor desconectado";
  }
  if (banner) {
    banner.classList.toggle("visible", !isOnline);
  }
}

// ============================================================================
// SIDEBAR COMPARTIDA (Navegación lateral)
// ============================================================================
const NAV_ITEMS = [
  {
    key: "dashboard",
    href: "index.html",
    label: "Panel General",
    icon: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><rect x="3" y="3" width="7" height="7" rx="1"/><rect x="14" y="3" width="7" height="7" rx="1"/><rect x="14" y="14" width="7" height="7" rx="1"/><rect x="3" y="14" width="7" height="7" rx="1"/></svg>`,
  },
  {
    key: "programas",
    href: "programas.html",
    label: "Programas",
    icon: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M4 19.5A2.5 2.5 0 0 1 6.5 17H20"/><path d="M6.5 2H20v20H6.5A2.5 2.5 0 0 1 4 19.5v-15A2.5 2.5 0 0 1 6.5 2z"/></svg>`,
  },
  {
    key: "aprendices",
    href: "aprendices.html",
    label: "Aprendices",
    icon: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M23 21v-2a4 4 0 0 0-3-3.87"/><path d="M16 3.13a4 4 0 0 1 0 7.75"/></svg>`,
  },
  {
    key: "instructores",
    href: "instructores.html",
    label: "Instructores",
    icon: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2"/><circle cx="12" cy="7" r="4"/></svg>`,
  },
  {
    key: "cursos",
    href: "cursos.html",
    label: "Cursos",
    icon: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><polygon points="12 2 2 7 12 12 22 7 12 2"/><polyline points="2 17 12 22 22 17"/><polyline points="2 12 12 17 22 12"/></svg>`,
  },
  {
    key: "matriculas",
    href: "matriculas.html",
    label: "Matrículas",
    icon: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><polyline points="14 2 14 8 20 8"/><line x1="16" y1="13" x2="8" y2="13"/><line x1="16" y1="17" x2="8" y2="17"/></svg>`,
  },
  {
    key: "calificaciones",
    href: "calificaciones.html",
    label: "Calificaciones",
    icon: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><polygon points="12 2 15.09 8.26 22 9.27 17 14.14 18.18 21.02 12 17.77 5.82 21.02 7 14.14 2 9.27 8.91 8.26 12 2"/></svg>`,
  },
  {
    key: "logs",
    href: "logs.html",
    label: "Logs de Actividad",
    section: "Sistema",
    icon: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="12" cy="12" r="10"/><polyline points="12 6 12 12 16 14"/></svg>`,
  },
];

/**
 * Inserta el HTML del menú lateral dentro de `<aside id="sidebar">` en la página actual
 * y configura el botón hamburguesa y el fondo oscuro para pantallas móviles.
 */
function mountSidebar(activeKey) {
  const sidebarEl = document.getElementById("sidebar");
  if (!sidebarEl) return;

  const linksHtml = NAV_ITEMS.map((item, idx) => {
    let section = "";
    if (idx === 1) {
      section = `<div class="nav-section-label">Entidades</div>`;
    } else if (item.section) {
      section = `<div class="nav-section-label">${escapeHtml(item.section)}</div>`;
    }
    const activeClass = item.key === activeKey ? "active" : "";
    const resolvedHref = resolvePageHref(item.key, item.href);
    return `${section}<a href="${resolvedHref}" class="nav-link ${activeClass}">${item.icon}<span>${item.label}</span></a>`;
  }).join("");

  const homeHref = resolvePageHref("dashboard", "index.html");

  sidebarEl.innerHTML = `
    <a href="${homeHref}" class="sidebar-brand">
      <div class="brand-icon">SG</div>
      <div class="brand-text">
        <span class="brand-title">SENA Gestión</span>
        <span class="brand-subtitle">CRUD Académico</span>
      </div>
    </a>
    <nav class="sidebar-nav">
      ${linksHtml}
    </nav>
    <div class="sidebar-footer">
      <div class="api-status">
        <span class="status-dot" id="api-status-dot"></span>
        <span id="api-status-text">Verificando API...</span>
      </div>
    </div>
  `;

  const menuBtn = document.getElementById("mobile-menu-btn");
  let overlay = document.getElementById("sidebar-overlay");
  if (!overlay) {
    overlay = document.createElement("div");
    overlay.id = "sidebar-overlay";
    overlay.className = "sidebar-overlay";
    document.body.appendChild(overlay);
  }

  const toggleSidebar = (open) => {
    sidebarEl.classList.toggle("open", open);
    overlay.classList.toggle("open", open);
  };

  if (menuBtn) {
    menuBtn.addEventListener("click", () =>
      toggleSidebar(!sidebarEl.classList.contains("open")),
    );
  }
  overlay.addEventListener("click", () => toggleSidebar(false));
  document.addEventListener("keydown", (e) => {
    if (e.key === "Escape" && sidebarEl.classList.contains("open")) {
      toggleSidebar(false);
    }
  });

  mountBackToTop();
  initSmartTopbar();
}

/**
 * Comportamiento inteligente del menú superior (.topbar fijo):
 * - Ajusta automáticamente el padding superior de `.main-content` a la altura real del topbar.
 * - Se oculta suavemente al deslizar hacia abajo.
 * - Reaparece de inmediato en cualquier punto de la página con 1 solo desliz hacia arriba.
 */
function initSmartTopbar() {
  const topbar = document.querySelector(".topbar");
  const mainContent = document.querySelector(".main-content");
  if (!topbar || topbar.dataset.smartInit === "true") return;
  topbar.dataset.smartInit = "true";

  const syncTopbarSpacer = () => {
    if (mainContent) {
      mainContent.style.paddingTop = `${topbar.offsetHeight}px`;
    }
  };

  syncTopbarSpacer();
  window.addEventListener("resize", syncTopbarSpacer, { passive: true });
  if (typeof ResizeObserver !== "undefined") {
    new ResizeObserver(syncTopbarSpacer).observe(topbar);
  }

  const getScrollTop = () =>
    Math.max(
      window.scrollY ||
        window.pageYOffset ||
        document.documentElement.scrollTop ||
        document.body.scrollTop ||
        0,
      0,
    );

  let lastScrollY = getScrollTop();
  let ticking = false;

  const updateTopbar = () => {
    const currentY = getScrollTop();
    const delta = currentY - lastScrollY;
    const sidebar = document.getElementById("sidebar");
    const sidebarOpen = sidebar && sidebar.classList.contains("open");
    const hideThreshold = Math.max(topbar.offsetHeight, 64);

    if (currentY <= 16 || sidebarOpen) {
      topbar.classList.remove("topbar-hidden");
      topbar.classList.toggle("topbar-scrolled", currentY > 8);
    } else if (delta > 4 && currentY > hideThreshold) {
      topbar.classList.add("topbar-hidden");
    } else if (delta < -1) {
      topbar.classList.remove("topbar-hidden");
      topbar.classList.add("topbar-scrolled");
    }

    lastScrollY = currentY;
    ticking = false;
  };

  const onScroll = () => {
    if (!ticking) {
      window.requestAnimationFrame(updateTopbar);
      ticking = true;
    }
  };

  window.addEventListener("scroll", onScroll, { passive: true });
  document.addEventListener("scroll", onScroll, { passive: true });
}

/**
 * Monta un botón flotante discreto "Volver arriba" para facilitar el scroll vertical.
 */
function mountBackToTop() {
  if (document.getElementById("back-to-top-btn")) return;

  const btn = document.createElement("button");
  btn.id = "back-to-top-btn";
  btn.type = "button";
  btn.className = "back-to-top";
  btn.title = "Volver arriba";
  btn.setAttribute("aria-label", "Volver arriba");
  btn.innerHTML = `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2"><polyline points="18 15 12 9 6 15"/></svg>`;
  document.body.appendChild(btn);

  const toggleVisibility = () => {
    btn.classList.toggle("visible", window.scrollY > 260);
  };

  window.addEventListener("scroll", toggleVisibility, { passive: true });
  btn.addEventListener("click", () => {
    window.scrollTo({ top: 0, behavior: "smooth" });
  });
  toggleVisibility();
}

/**
 * Asigna automáticamente `data-label` a cada celda <td> a partir de los <th>
 * de la tabla, para que en vista móvil cada fila se muestre como una tarjeta
 * limpia (etiqueta + valor) sin aplastar columnas ni usar scroll horizontal.
 */
function applyMobileTableLabels(tableBody) {
  if (!tableBody) return;
  const table = tableBody.closest("table");
  if (!table) return;
  const headers = Array.from(table.querySelectorAll("thead th")).map((th) =>
    th.textContent.trim(),
  );
  if (headers.length === 0) return;

  tableBody.querySelectorAll("tr").forEach((row) => {
    const cells = row.querySelectorAll("td");
    // Omite filas de estado vacío o skeleton que usan colspan
    if (cells.length === 1 && cells[0].hasAttribute("colspan")) return;

    cells.forEach((cell, idx) => {
      if (headers[idx]) {
        cell.setAttribute("data-label", headers[idx]);
      }
      if (cell.querySelector(".actions-cell")) {
        cell.classList.add("td-actions");
      }
    });
  });
}

/**
 * Dibuja filas skeleton animadas mientras cargan los datos de una tabla.
 */
function renderTableSkeleton(tableBody, colCount = 5, rows = 4) {
  if (!tableBody) return;
  const skeletonRows = Array.from({ length: rows })
    .map(
      () => `
      <tr class="skeleton-row">
        <td colspan="${colCount}">
          <div class="skeleton-line"></div>
        </td>
      </tr>
    `,
    )
    .join("");
  tableBody.innerHTML = skeletonRows;
}
