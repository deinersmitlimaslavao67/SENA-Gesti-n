/**
 * ============================================================================
 * APP.JS — Lógica central del sistema CRUD Académico
 * ============================================================================
 * Este archivo controla todas las páginas HTML del proyecto (index, programas,
 * aprendices, instructores, cursos, matriculas y calificaciones).
 *
 * Arquitectura general:
 * 1. Capa HTTP (`api`): realiza las peticiones fetch (GET, POST, PATCH, DELETE)
 *    hacia JSON Server en http://localhost:3000.
 * 2. Helpers de UI: funciones auxiliares para seguridad (escapeHtml), formatos
 *    de ID, notificaciones toast, modal de confirmación e indicador de conexión.
 * 3. Sidebar compartida: construye el menú lateral dinámicamente en todas las páginas.
 * 4. Configuración por entidad (`ENTITY_CONFIGS`): define cómo leer el formulario,
 *    rellenarlo al editar, dibujar filas en la tabla y buscar en cada módulo.
 * 5. Controlador genérico (`initEntityPage`): maneja el ciclo CRUD completo
 *    (cargar, crear, editar, eliminar, buscar) reutilizando `ENTITY_CONFIGS`.
 * 6. Controlador del Dashboard (`initDashboard`): carga estadísticas para index.html.
 * 7. Auto-inicialización (`DOMContentLoaded`): lee `data-page` del `<body>` para
 *    decidir qué controlador ejecutar.
 * ============================================================================
 */

// URL base donde corre json-server (ejecutado desde la carpeta "node" con message.json).
// Si cambias el puerto de json-server, solo necesitas actualizar esta constante.
const API_BASE = "http://localhost:3000";

// ============================================================================
// 1. UTILIDADES HTTP (CRUD con fetch + metadatos de código HTTP)
// ============================================================================
// Diccionario estándar de textos HTTP usado como respaldo cuando el servidor
// omite `res.statusText` (común en HTTP/2 o servidores minimalistas).
const HTTP_STATUS_TEXT = {
  200: "OK",
  201: "Created",
  202: "Accepted",
  204: "No Content",
  400: "Bad Request",
  401: "Unauthorized",
  403: "Forbidden",
  404: "Not Found",
  409: "Conflict",
  422: "Unprocessable Entity",
  500: "Internal Server Error",
  502: "Bad Gateway",
  503: "Service Unavailable",
};

function getHttpStatusText(status, rawStatusText = "") {
  const clean = (rawStatusText || "").trim();
  return clean || HTTP_STATUS_TEXT[status] || "Respuesta HTTP";
}

function formatHttpStatus(status, rawStatusText = "") {
  if (!status) return "Sin conexión";
  return `${status} ${getHttpStatusText(status, rawStatusText)}`;
}

/**
 * Error enriquecido con los metadatos HTTP reales devueltos por el servidor.
 */
class ApiError extends Error {
  constructor(message, { status, statusText, method, endpoint }) {
    super(message);
    this.name = "ApiError";
    this.status = status;
    this.statusText = statusText;
    this.method = method;
    this.endpoint = endpoint;
  }
}

// Objeto que centraliza todas las llamadas a la API REST de json-server.
// Cada método devuelve `{ data, status, statusText, method, endpoint, ok }`
// para que la interfaz muestre el código HTTP real devuelto por el servidor.
const api = {
  async request(method, endpoint, payload = undefined) {
    const options = { method };
    if (payload !== undefined) {
      options.headers = { "Content-Type": "application/json" };
      options.body = JSON.stringify(payload);
    }

    const res = await fetch(`${API_BASE}${endpoint}`, options);
    const status = res.status;
    const statusText = getHttpStatusText(status, res.statusText);

    if (!res.ok) {
      throw new ApiError(
        `Error en ${method} ${endpoint} (${status} ${statusText})`,
        { status, statusText, method, endpoint },
      );
    }

    let data = null;
    if (status !== 204) {
      const rawText = await res.text();
      if (rawText) {
        try {
          data = JSON.parse(rawText);
        } catch {
          data = rawText;
        }
      }
    }

    return {
      data,
      status,
      statusText,
      method,
      endpoint,
      ok: res.ok,
    };
  },

  /**
   * READ (Leer todos): obtiene el arreglo completo de una colección.
   * Ejemplo: api.getAll("programas") -> GET http://localhost:3000/programas (200 OK)
   */
  getAll(entity) {
    return this.request("GET", `/${entity}`);
  },

  /**
   * READ BY ID (Consultar un registro por ID/término):
   * Ejemplo: api.getById("instructores", "1") -> GET /instructores/1 (200 OK o 404 Not Found)
   */
  getById(entity, id) {
    return this.request("GET", `/${entity}/${encodeURIComponent(id)}`);
  },

  /**
   * CREATE (Crear): envía un nuevo objeto para guardarlo en message.json.
   * Ejemplo: api.create("programas", { nombre: "..." }) -> POST /programas (201 Created)
   */
  create(entity, payload) {
    return this.request("POST", `/${entity}`, payload);
  },

  /**
   * UPDATE (Actualizar parcialmente): modifica solo los campos enviados de un registro por su ID.
   * Ejemplo: api.update("programas", "1", { nombre: "..." }) -> PATCH /programas/1 (200 OK)
   */
  update(entity, id, payload) {
    return this.request("PATCH", `/${entity}/${encodeURIComponent(id)}`, payload);
  },

  /**
   * DELETE (Eliminar): borra un registro específico por su ID.
   * Ejemplo: api.remove("programas", "1") -> DELETE /programas/1 (200 OK)
   */
  remove(entity, id) {
    return this.request("DELETE", `/${entity}/${encodeURIComponent(id)}`);
  },
};

// ============================================================================
// 2. HELPERS DE UI (Seguridad, formato, notificaciones, modal y estado API)
// ============================================================================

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
 * - Si contiene solo dígitos (ej. "1"), lo convierte a número (1) para mantener
 *   consistencia con las llaves foráneas numéricas en message.json (ej. instructorId: 1).
 * - Si es alfanumérico (como los IDs generados por json-server v1, ej. "A2raMW5ayuM"),
 *   lo conserva como string.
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
 * @param {string} message - Texto a mostrar.
 * @param {"success"|"created"|"warning"|"error"|"info"} type - Define el color del borde.
 * @param {{ method?: string, status?: number|null, statusText?: string, endpoint?: string }|null} httpMeta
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

// ============================================================================
// 2.1 LOGS AUTOMÁTICOS DE ACTIVIDAD (JSON Server /logs + respaldo localStorage)
// ============================================================================
const ACTIVITY_LOGS_STORAGE_KEY = "sena_gestion_activity_logs";
const ACTIVITY_LOGS_MAX_LOCAL = 300;

const activityLogger = {
  readLocal() {
    try {
      const raw = localStorage.getItem(ACTIVITY_LOGS_STORAGE_KEY);
      const parsed = raw ? JSON.parse(raw) : [];
      return Array.isArray(parsed) ? parsed : [];
    } catch {
      return [];
    }
  },

  writeLocal(logs) {
    try {
      const trimmed = logs.slice(0, ACTIVITY_LOGS_MAX_LOCAL);
      localStorage.setItem(ACTIVITY_LOGS_STORAGE_KEY, JSON.stringify(trimmed));
    } catch {
      // Ignora errores de cuota en modo privado
    }
  },

  /**
   * Registra automáticamente una operación en localStorage y la sincroniza
   * en segundo plano con JSON Server (POST /logs) sin bloquear la interfaz.
   */
  record({ method, status, statusText, endpoint, message, moduleName }) {
    // Evita registrar operaciones sobre el propio endpoint /logs
    if (endpoint && String(endpoint).startsWith("/logs")) return;

    const now = new Date();
    const entry = {
      logKey: `${now.getTime()}-${Math.random().toString(36).slice(2, 7)}`,
      timestamp: now.toISOString(),
      fechaHora: now.toLocaleString("es-CO", {
        year: "numeric",
        month: "2-digit",
        day: "2-digit",
        hour: "2-digit",
        minute: "2-digit",
        second: "2-digit",
        hour12: false,
      }),
      modulo: moduleName || document.body.dataset.page || "general",
      metodo: (method || "HTTP").toUpperCase(),
      status: status ?? null,
      statusText: formatHttpStatus(status, statusText),
      endpoint: endpoint || "",
      mensaje: message || "",
    };

    // 1. Guarda inmediatamente en localStorage (disponible incluso offline)
    const current = this.readLocal();
    current.unshift(entry);
    this.writeLocal(current);

    // 2. Sincroniza en segundo plano con JSON Server (POST /logs)
    fetch(`${API_BASE}/logs`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(entry),
    }).catch(() => {
      // Si el servidor está apagado o aún no tiene /logs, conserva el log local
    });
  },

  /**
   * Obtiene los logs combinando JSON Server (/logs) y localStorage,
   * eliminando duplicados por `logKey` y ordenando del más reciente al más antiguo.
   */
  async loadAll() {
    const localLogs = this.readLocal();
    let serverLogs = [];
    let serverOnline = false;

    try {
      const res = await fetch(`${API_BASE}/logs`);
      if (res.ok) {
        const data = await res.json();
        if (Array.isArray(data)) {
          serverLogs = data;
          serverOnline = true;
        }
      }
    } catch {
      serverOnline = false;
    }

    const mergedMap = new Map();
    [...serverLogs, ...localLogs].forEach((item) => {
      const key =
        item.logKey ||
        `${item.timestamp || ""}-${item.metodo || ""}-${item.endpoint || ""}-${item.id || ""}`;
      if (!mergedMap.has(key)) {
        mergedMap.set(key, item);
      }
    });

    const merged = Array.from(mergedMap.values()).sort((a, b) => {
      const ta = new Date(a.timestamp || 0).getTime();
      const tb = new Date(b.timestamp || 0).getTime();
      return tb - ta;
    });

    this.writeLocal(merged);
    return { logs: merged, serverOnline };
  },

  /**
   * Limpia el historial de logs tanto en localStorage como en JSON Server (/logs).
   */
  async clearAll() {
    this.writeLocal([]);
    try {
      const res = await fetch(`${API_BASE}/logs`);
      if (res.ok) {
        const serverLogs = await res.json();
        if (Array.isArray(serverLogs) && serverLogs.length > 0) {
          await Promise.all(
            serverLogs
              .filter((item) => item && item.id !== undefined)
              .map((item) =>
                fetch(`${API_BASE}/logs/${encodeURIComponent(item.id)}`, {
                  method: "DELETE",
                }),
              ),
          );
        }
      }
    } catch {
      // Si el servidor no responde, al menos se limpió el almacenamiento local
    }
  },
};

/**
 * Ejecuta una consulta GET segura hacia un recurso inexistente para demostrar
 * una respuesta 404 Not Found real del servidor sin modificar datos ni bloquearlo.
 */
async function simulateSafe404(triggerBtn = null) {
  const page = document.body.dataset.page;
  const targetEntity =
    page && ENTITY_CONFIGS[page] ? page : "programas";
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

  // Inserta el banner de estado HTTP justo después de #offline-banner en .page-body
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
        ? `<a href="logs.html" class="http-logs-link" title="Ver historial completo de logs">Ver logs</a>`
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

    // Reinicia la animación sutil de pulso para evidenciar el cambio en pantalla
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
    // Reutiliza el modal si ya existe en el DOM; si no, lo construye e inserta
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

    // Actualiza título, mensaje y hace visible el modal
    backdrop.querySelector("#modal-title").textContent = title;
    backdrop.querySelector("#modal-message").textContent = message;
    backdrop.classList.add("open");

    // Cierra el modal, limpia los listeners (para evitar fugas o disparos duplicados)
    // y resuelve la promesa con la decisión del usuario
    const cleanup = (result) => {
      backdrop.classList.remove("open");
      cancelBtn.removeEventListener("click", onCancel);
      confirmBtn.removeEventListener("click", onConfirm);
      backdrop.removeEventListener("click", onBackdrop);
      resolve(result);
    };

    const cancelBtn = backdrop.querySelector("#modal-cancel");
    const confirmBtn = backdrop.querySelector("#modal-confirm");
    const onCancel = () => cleanup(false);
    const onConfirm = () => cleanup(true);
    // Si hace clic fuera del cuadro (en el fondo oscuro), se toma como cancelar
    const onBackdrop = (e) => {
      if (e.target === backdrop) cleanup(false);
    };

    cancelBtn.addEventListener("click", onCancel);
    confirmBtn.addEventListener("click", onConfirm);
    backdrop.addEventListener("click", onBackdrop);
  });
}

/**
 * Actualiza visualmente el estado de conexión con JSON Server:
 * - Punto verde/rojo y texto en la parte inferior del sidebar.
 * - Banner rojo de advertencia en la parte superior de la página si está desconectado.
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
// 3. SIDEBAR COMPARTIDA (Navegación lateral)
// ============================================================================

// Lista de enlaces del menú lateral. `key` debe coincidir con `data-page` del <body>
// para marcar automáticamente la pestaña activa.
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

  // Genera los enlaces y agrega subtítulos de sección ("Entidades", "Sistema")
  const linksHtml = NAV_ITEMS.map((item, idx) => {
    let section = "";
    if (idx === 1) {
      section = `<div class="nav-section-label">Entidades</div>`;
    } else if (item.section) {
      section = `<div class="nav-section-label">${escapeHtml(item.section)}</div>`;
    }
    const activeClass = item.key === activeKey ? "active" : "";
    return `${section}<a href="${item.href}" class="nav-link ${activeClass}">${item.icon}<span>${item.label}</span></a>`;
  }).join("");

  // Inyecta marca, navegación e indicador de estado de la API
  sidebarEl.innerHTML = `
    <a href="index.html" class="sidebar-brand">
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

  // Configuración del menú desplegable en dispositivos móviles
  const menuBtn = document.getElementById("mobile-menu-btn");
  let overlay = document.getElementById("sidebar-overlay");
  if (!overlay) {
    overlay = document.createElement("div");
    overlay.id = "sidebar-overlay";
    overlay.className = "sidebar-overlay";
    document.body.appendChild(overlay);
  }

  // Abre o cierra el sidebar y su fondo oscuro simultáneamente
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
}

// ============================================================================
// 4. ICONOS Y BOTONES DE ACCIÓN PARA LAS TABLAS
// ============================================================================
const ICON_EDIT = `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M11 4H4a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-7"/><path d="M18.5 2.5a2.121 2.121 0 0 1 3 3L12 15l-4 1 1-4 9.5-9.5z"/></svg>`;
const ICON_DELETE = `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><polyline points="3 6 5 6 21 6"/><path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"/><line x1="10" y1="11" x2="10" y2="17"/><line x1="14" y1="11" x2="14" y2="17"/></svg>`;

/**
 * Genera los botones de Editar y Eliminar para la última columna de cada fila.
 * Usa atributos `data-action` y `data-id` para que el listener delegado en `tbody`
 * sepa qué acción ejecutar y sobre qué registro.
 */
function renderActionButtons(id) {
  const safeId = escapeHtml(id);
  return `
    <div class="actions-cell">
      <button type="button" class="btn-icon edit" data-action="edit" data-id="${safeId}" title="Editar registro">${ICON_EDIT}</button>
      <button type="button" class="btn-icon delete" data-action="delete" data-id="${safeId}" title="Eliminar registro">${ICON_DELETE}</button>
    </div>
  `;
}

// ============================================================================
// 5. CONFIGURACIÓN POR ENTIDAD (ENTITY_CONFIGS)
// ============================================================================
// Cada clave de este objeto corresponde EXACTAMENTE al nombre de la colección
// en message.json y al valor de `data-page` en su archivo HTML.
//
// Cada entidad define:
// - singular / plural: textos usados en títulos, alertas y estados vacíos.
// - relations: arreglo de otras colecciones que necesita cargar para sus <select>
//   o para mostrar nombres en lugar de IDs en la tabla.
// - populateSelects(form, rel) [opcional]: llena los <select> con datos relacionados.
// - readForm(form): extrae los valores del formulario y arma el objeto JSON a guardar.
// - fillForm(form, item): carga los datos de un registro en el formulario al editar.
// - renderRow(item, rel): devuelve las celdas <td> de una fila de la tabla.
// - searchText(item, rel): concatena el texto por el que se puede filtrar en el buscador.
const ENTITY_CONFIGS = {
  // --------------------------------------------------------------------------
  // ENTIDAD: PROGRAMAS (programas.html -> /programas)
  // --------------------------------------------------------------------------
  programas: {
    singular: "programa",
    plural: "programas",
    relations: [], // No depende de ninguna otra colección
    readForm(form) {
      return {
        nombre: form.nombre.value.trim(),
        codigo: form.codigo.value.trim().toUpperCase(), // Guarda el código en mayúsculas
        nivel: form.nivel.value,
        duracion: Number(form.duracion.value) || 0, // Convierte duración a número
        estado: form.estado.checked, // Checkbox -> booleano (true/false)
      };
    },
    fillForm(form, item) {
      form.nombre.value = item.nombre || "";
      form.codigo.value = item.codigo || "";
      form.nivel.value = item.nivel || "Tecnólogo";
      form.duracion.value = item.duracion ?? "";
      form.estado.checked =
        item.estado !== undefined ? Boolean(item.estado) : true;
    },
    renderRow(item) {
      // Construye la etiqueta visual según el valor booleano de `estado`
      const estadoBadge =
        item.estado === true
          ? `<span class="badge badge-success">Activo</span>`
          : item.estado === false
            ? `<span class="badge badge-danger">Inactivo</span>`
            : `<span class="badge badge-neutral">Sin definir</span>`;
      return `
        <td>
          <div class="cell-primary">${escapeHtml(item.nombre || "Sin nombre")}</div>
          <div class="cell-secondary">ID: ${escapeHtml(item.id)}</div>
        </td>
        <td>${item.codigo ? `<span class="badge-code">${escapeHtml(item.codigo)}</span>` : "—"}</td>
        <td>${escapeHtml(item.nivel || "—")}</td>
        <td>${item.duracion ? `${escapeHtml(item.duracion)} meses` : "—"}</td>
        <td>${estadoBadge}</td>
        <td>${renderActionButtons(item.id)}</td>
      `;
    },
    searchText(item) {
      return `${item.nombre || ""} ${item.codigo || ""} ${item.nivel || ""}`;
    },
  },

  // --------------------------------------------------------------------------
  // ENTIDAD: APRENDICES (aprendices.html -> /aprendices)
  // --------------------------------------------------------------------------
  aprendices: {
    singular: "aprendiz",
    plural: "aprendices",
    relations: [],
    readForm(form) {
      return {
        documento: form.documento.value.trim(),
        nombres: form.nombres.value.trim(),
        apellidos: form.apellidos.value.trim(),
        correo: form.correo.value.trim(),
        telefono: form.telefono.value.trim(),
        fechaNacimiento: form.fechaNacimiento.value,
        ciudad: form.ciudad.value.trim(),
        estado: form.estado.value, // Select -> string ("Activo" | "Inactivo")
      };
    },
    fillForm(form, item) {
      form.documento.value = item.documento || "";
      form.nombres.value = item.nombres || "";
      form.apellidos.value = item.apellidos || "";
      form.correo.value = item.correo || "";
      form.telefono.value = item.telefono || "";
      form.fechaNacimiento.value = item.fechaNacimiento || "";
      form.ciudad.value = item.ciudad || "";
      form.estado.value = item.estado || "Activo";
    },
    renderRow(item) {
      const badgeClass =
        item.estado === "Activo" ? "badge-success" : "badge-danger";
      return `
        <td>
          <div class="cell-primary">${escapeHtml(item.nombres || "")} ${escapeHtml(item.apellidos || "")}</div>
          <div class="cell-secondary">Doc: ${escapeHtml(item.documento || "—")}</div>
        </td>
        <td>
          <div>${escapeHtml(item.correo || "—")}</div>
          <div class="cell-secondary">${escapeHtml(item.telefono || "—")}</div>
        </td>
        <td>${escapeHtml(item.ciudad || "—")}</td>
        <td>${escapeHtml(item.fechaNacimiento || "—")}</td>
        <td><span class="badge ${badgeClass}">${escapeHtml(item.estado || "—")}</span></td>
        <td>${renderActionButtons(item.id)}</td>
      `;
    },
    searchText(item) {
      return `${item.documento || ""} ${item.nombres || ""} ${item.apellidos || ""} ${item.correo || ""} ${item.ciudad || ""} ${item.estado || ""}`;
    },
  },

  // --------------------------------------------------------------------------
  // ENTIDAD: INSTRUCTORES (instructores.html -> /instructores)
  // --------------------------------------------------------------------------
  instructores: {
    singular: "instructor",
    plural: "instructores",
    relations: [],
    readForm(form) {
      return {
        documento: form.documento.value.trim(),
        nombres: form.nombres.value.trim(),
        apellidos: form.apellidos.value.trim(),
        correo: form.correo.value.trim(),
        especialidad: form.especialidad.value.trim(),
        estado: form.estado.checked, // Checkbox -> booleano
      };
    },
    fillForm(form, item) {
      form.documento.value = item.documento || "";
      form.nombres.value = item.nombres || "";
      form.apellidos.value = item.apellidos || "";
      form.correo.value = item.correo || "";
      form.especialidad.value = item.especialidad || "";
      form.estado.checked =
        item.estado !== undefined ? Boolean(item.estado) : true;
    },
    renderRow(item) {
      const estadoBadge = item.estado
        ? `<span class="badge badge-success">Activo</span>`
        : `<span class="badge badge-danger">Inactivo</span>`;
      return `
        <td>
          <div class="cell-primary">${escapeHtml(item.nombres || "")} ${escapeHtml(item.apellidos || "")}</div>
          <div class="cell-secondary">Doc: ${escapeHtml(item.documento || "—")}</div>
        </td>
        <td>${escapeHtml(item.correo || "—")}</td>
        <td><span class="badge badge-info">${escapeHtml(item.especialidad || "—")}</span></td>
        <td>${estadoBadge}</td>
        <td>${renderActionButtons(item.id)}</td>
      `;
    },
    searchText(item) {
      return `${item.documento || ""} ${item.nombres || ""} ${item.apellidos || ""} ${item.correo || ""} ${item.especialidad || ""}`;
    },
  },

  // --------------------------------------------------------------------------
  // ENTIDAD: CURSOS (cursos.html -> /cursos)
  // Relación: cada curso pertenece a un instructor (`instructorId`).
  // --------------------------------------------------------------------------
  cursos: {
    singular: "curso",
    plural: "cursos",
    relations: ["instructores"], // Se carga /instructores en paralelo con /cursos
    populateSelects(form, rel) {
      const select = form.instructorId;
      const currentVal = select.value; // Preserva selección previa si se recarga
      const instructores = rel.instructores || [];
      select.innerHTML =
        `<option value="">Seleccione un instructor...</option>` +
        instructores
          .map(
            (inst) =>
              `<option value="${escapeHtml(inst.id)}">${escapeHtml(inst.nombres)} ${escapeHtml(inst.apellidos)} (${escapeHtml(inst.especialidad || "General")})</option>`,
          )
          .join("");
      if (currentVal) select.value = currentVal;
    },
    readForm(form) {
      return {
        nombre: form.nombre.value.trim(),
        descripcion: form.descripcion.value.trim(),
        horas: Number(form.horas.value) || 0,
        instructorId: parseIdValue(form.instructorId.value),
        estado: form.estado.value,
      };
    },
    fillForm(form, item) {
      form.nombre.value = item.nombre || "";
      form.descripcion.value = item.descripcion || "";
      form.horas.value = item.horas ?? "";
      // Se convierte a String porque los `value` de <option> siempre son strings
      form.instructorId.value =
        item.instructorId !== undefined ? String(item.instructorId) : "";
      form.estado.value = item.estado || "Disponible";
    },
    renderRow(item, rel) {
      // Busca el instructor correspondiente comparando como String (evita fallos entre "1" y 1)
      const inst = (rel.instructores || []).find(
        (i) => String(i.id) === String(item.instructorId),
      );
      const instName = inst
        ? `${inst.nombres} ${inst.apellidos}`
        : `ID #${item.instructorId ?? "—"}`;
      // Mapa de colores de badge según el estado del curso
      const badgeMap = {
        Disponible: "badge-success",
        "En curso": "badge-info",
        Finalizado: "badge-neutral",
        Inactivo: "badge-danger",
      };
      const badgeClass = badgeMap[item.estado] || "badge-neutral";
      return `
        <td>
          <div class="cell-primary">${escapeHtml(item.nombre || "Sin nombre")}</div>
          <div class="cell-secondary">${escapeHtml(item.descripcion || "Sin descripción")}</div>
        </td>
        <td><span class="badge badge-neutral">${escapeHtml(item.horas ?? 0)} hrs</span></td>
        <td>${escapeHtml(instName)}</td>
        <td><span class="badge ${badgeClass}">${escapeHtml(item.estado || "—")}</span></td>
        <td>${renderActionButtons(item.id)}</td>
      `;
    },
    searchText(item, rel) {
      const inst = (rel.instructores || []).find(
        (i) => String(i.id) === String(item.instructorId),
      );
      const instName = inst ? `${inst.nombres} ${inst.apellidos}` : "";
      return `${item.nombre || ""} ${item.descripcion || ""} ${instName} ${item.estado || ""}`;
    },
  },

  // --------------------------------------------------------------------------
  // ENTIDAD: MATRÍCULAS (matriculas.html -> /matriculas)
  // Relaciones: une un aprendiz (`aprendizId`) con un curso (`cursoId`).
  // --------------------------------------------------------------------------
  matriculas: {
    singular: "matrícula",
    plural: "matrículas",
    relations: ["aprendices", "cursos"],
    populateSelects(form, rel) {
      const selAprendiz = form.aprendizId;
      const selCurso = form.cursoId;
      const curApr = selAprendiz.value;
      const curCur = selCurso.value;

      // Rellena el desplegable de aprendices
      selAprendiz.innerHTML =
        `<option value="">Seleccione un aprendiz...</option>` +
        (rel.aprendices || [])
          .map(
            (a) =>
              `<option value="${escapeHtml(a.id)}">${escapeHtml(a.nombres)} ${escapeHtml(a.apellidos)} — ${escapeHtml(a.documento || "")}</option>`,
          )
          .join("");

      // Rellena el desplegable de cursos
      selCurso.innerHTML =
        `<option value="">Seleccione un curso...</option>` +
        (rel.cursos || [])
          .map(
            (c) =>
              `<option value="${escapeHtml(c.id)}">${escapeHtml(c.nombre)} (${escapeHtml(c.horas ?? 0)} hrs)</option>`,
          )
          .join("");

      if (curApr) selAprendiz.value = curApr;
      if (curCur) selCurso.value = curCur;
    },
    readForm(form) {
      return {
        aprendizId: parseIdValue(form.aprendizId.value),
        cursoId: parseIdValue(form.cursoId.value),
        fechaMatricula: form.fechaMatricula.value,
        estado: form.estado.value,
      };
    },
    fillForm(form, item) {
      form.aprendizId.value =
        item.aprendizId !== undefined ? String(item.aprendizId) : "";
      form.cursoId.value =
        item.cursoId !== undefined ? String(item.cursoId) : "";
      form.fechaMatricula.value = item.fechaMatricula || "";
      form.estado.value = item.estado || "Matriculado";
    },
    renderRow(item, rel) {
      // Resuelve los nombres del aprendiz y del curso a partir de sus IDs
      const apr = (rel.aprendices || []).find(
        (a) => String(a.id) === String(item.aprendizId),
      );
      const cur = (rel.cursos || []).find(
        (c) => String(c.id) === String(item.cursoId),
      );
      const aprName = apr
        ? `${apr.nombres} ${apr.apellidos}`
        : `Aprendiz #${item.aprendizId ?? "—"}`;
      const curName = cur ? cur.nombre : `Curso #${item.cursoId ?? "—"}`;

      const badgeMap = {
        Matriculado: "badge-success",
        Completado: "badge-info",
        Retirado: "badge-danger",
      };
      const badgeClass = badgeMap[item.estado] || "badge-neutral";

      return `
        <td><span class="badge-code">#${escapeHtml(item.id)}</span></td>
        <td>
          <div class="cell-primary">${escapeHtml(aprName)}</div>
          ${apr ? `<div class="cell-secondary">Doc: ${escapeHtml(apr.documento || "")}</div>` : ""}
        </td>
        <td>${escapeHtml(curName)}</td>
        <td>${escapeHtml(item.fechaMatricula || "—")}</td>
        <td><span class="badge ${badgeClass}">${escapeHtml(item.estado || "—")}</span></td>
        <td>${renderActionButtons(item.id)}</td>
      `;
    },
    searchText(item, rel) {
      const apr = (rel.aprendices || []).find(
        (a) => String(a.id) === String(item.aprendizId),
      );
      const cur = (rel.cursos || []).find(
        (c) => String(c.id) === String(item.cursoId),
      );
      return `${item.id} ${apr ? `${apr.nombres} ${apr.apellidos}` : ""} ${cur ? cur.nombre : ""} ${item.fechaMatricula || ""} ${item.estado || ""}`;
    },
  },

  // --------------------------------------------------------------------------
  // ENTIDAD: CALIFICACIONES (calificaciones.html -> /calificaciones)
  // Relaciones: depende de `matriculas`, y a través de cada matrícula obtiene
  // el `aprendiz` y el `curso` para mostrar etiquetas legibles.
  // --------------------------------------------------------------------------
  calificaciones: {
    singular: "calificación",
    plural: "calificaciones",
    relations: ["matriculas", "aprendices", "cursos"],
    populateSelects(form, rel) {
      const selMat = form.matriculaId;
      const curMat = selMat.value;
      const matriculas = rel.matriculas || [];
      const aprendices = rel.aprendices || [];
      const cursos = rel.cursos || [];

      // Muestra cada matrícula con formato: "#1 — Juan Pérez · Fundamentos de Java"
      selMat.innerHTML =
        `<option value="">Seleccione una matrícula...</option>` +
        matriculas
          .map((m) => {
            const apr = aprendices.find(
              (a) => String(a.id) === String(m.aprendizId),
            );
            const cur = cursos.find((c) => String(c.id) === String(m.cursoId));
            const label = `#${m.id} — ${apr ? `${apr.nombres} ${apr.apellidos}` : `Aprendiz #${m.aprendizId}`} · ${cur ? cur.nombre : `Curso #${m.cursoId}`}`;
            return `<option value="${escapeHtml(m.id)}">${escapeHtml(label)}</option>`;
          })
          .join("");

      if (curMat) selMat.value = curMat;
    },
    readForm(form) {
      return {
        matriculaId: parseIdValue(form.matriculaId.value),
        nota: Number(form.nota.value),
        observacion: form.observacion.value.trim(),
        fecha: form.fecha.value,
      };
    },
    fillForm(form, item) {
      form.matriculaId.value =
        item.matriculaId !== undefined ? String(item.matriculaId) : "";
      form.nota.value = item.nota ?? "";
      form.observacion.value = item.observacion || "";
      form.fecha.value = item.fecha || "";
    },
    renderRow(item, rel) {
      // Encadena la relación: calificación -> matrícula -> aprendiz y curso
      const mat = (rel.matriculas || []).find(
        (m) => String(m.id) === String(item.matriculaId),
      );
      const apr = mat
        ? (rel.aprendices || []).find(
            (a) => String(a.id) === String(mat.aprendizId),
          )
        : null;
      const cur = mat
        ? (rel.cursos || []).find((c) => String(c.id) === String(mat.cursoId))
        : null;

      // Asigna color a la nota: verde >= 4.0, amarillo >= 3.0, rojo < 3.0
      const nota = Number(item.nota);
      let notaClass = "badge-neutral";
      if (!Number.isNaN(nota)) {
        if (nota >= 4.0) notaClass = "badge-success";
        else if (nota >= 3.0) notaClass = "badge-warning";
        else notaClass = "badge-danger";
      }

      return `
        <td>
          <div class="cell-primary">${apr ? escapeHtml(`${apr.nombres} ${apr.apellidos}`) : `Matrícula #${escapeHtml(item.matriculaId ?? "—")}`}</div>
          <div class="cell-secondary">${cur ? escapeHtml(cur.nombre) : `ID Matrícula: ${escapeHtml(item.matriculaId ?? "—")}`}</div>
        </td>
        <td><span class="badge ${notaClass}">${Number.isNaN(nota) ? "—" : nota.toFixed(1)}</span></td>
        <td>${escapeHtml(item.observacion || "—")}</td>
        <td>${escapeHtml(item.fecha || "—")}</td>
        <td>${renderActionButtons(item.id)}</td>
      `;
    },
    searchText(item, rel) {
      const mat = (rel.matriculas || []).find(
        (m) => String(m.id) === String(item.matriculaId),
      );
      const apr = mat
        ? (rel.aprendices || []).find(
            (a) => String(a.id) === String(mat.aprendizId),
          )
        : null;
      const cur = mat
        ? (rel.cursos || []).find((c) => String(c.id) === String(mat.cursoId))
        : null;
      return `${apr ? `${apr.nombres} ${apr.apellidos}` : ""} ${cur ? cur.nombre : ""} ${item.nota ?? ""} ${item.observacion || ""} ${item.fecha || ""}`;
    },
  },
};

// ============================================================================
// 6. CONTROLADOR GENÉRICO DE PÁGINA CRUD
// ============================================================================
/**
 * Inicializa cualquiera de las 6 páginas de entidades (programas, aprendices,
 * instructores, cursos, matriculas o calificaciones).
 * Conecta el DOM de la página con `api` y con la configuración de `ENTITY_CONFIGS`.
 */
async function initEntityPage(entityName) {
  const config = ENTITY_CONFIGS[entityName];
  if (!config) return; // Si el nombre no existe en ENTITY_CONFIGS, no hace nada

  // Dibuja el menú lateral marcando esta entidad como activa
  mountSidebar(entityName);

  // Referencias a los elementos clave del HTML (son los mismos IDs en las 6 páginas)
  const form = document.getElementById("entity-form");
  const formCard = document.getElementById("form-card");
  const formTitle = document.getElementById("form-title");
  const submitBtn = document.getElementById("submit-btn");
  const cancelEditBtn = document.getElementById("cancel-edit-btn");
  const tableBody = document.getElementById("table-body");
  const searchInput = document.getElementById("search-input");
  const countPill = document.getElementById("record-count");

  // Estado local en memoria de la página actual
  let records = []; // Registros de la entidad principal traídos de la API
  let relationsData = {}; // Diccionario con los arreglos de colecciones relacionadas
  let editingId = null; // Si es null -> modo Crear (POST); si tiene ID -> modo Editar (PATCH)

  /**
   * Restablece el formulario al modo "Crear nuevo registro".
   */
  function resetFormMode() {
    editingId = null;
    form.reset(); // Limpia todos los inputs a su valor inicial en el HTML
    if (formCard) formCard.classList.remove("editing");
    if (formTitle) formTitle.textContent = `Nuevo ${config.singular}`;
    if (submitBtn) submitBtn.textContent = "Guardar registro";
    if (cancelEditBtn) cancelEditBtn.style.display = "none";
  }

  /**
   * Pasa el formulario a modo "Editar", cargando los valores del registro seleccionado.
   */
  function enterEditMode(item) {
    editingId = item.id;
    config.fillForm(form, item); // Llena cada campo del formulario con los datos del registro
    if (formCard) formCard.classList.add("editing"); // Resalta la tarjeta visualmente
    if (formTitle)
      formTitle.textContent = `Editar ${config.singular} #${item.id}`;
    if (submitBtn) submitBtn.textContent = "Actualizar cambios";
    if (cancelEditBtn) cancelEditBtn.style.display = "inline-flex";
    form.scrollIntoView({ behavior: "smooth", block: "nearest" });
  }

  /**
   * Filtra `records` según el texto del buscador (incluyendo coincidencia exacta por ID).
   */
  function getFilteredRecords(rawQuery) {
    const query = (rawQuery || "").trim().toLowerCase();
    if (!query) return records;
    return records.filter((item) => {
      const idMatch =
        item.id !== undefined && String(item.id).toLowerCase() === query;
      const textMatch = config
        .searchText(item, relationsData)
        .toLowerCase()
        .includes(query);
      return idMatch || textMatch;
    });
  }

  /**
   * Filtra `records` según el texto del buscador y vuelve a dibujar las filas en `<tbody>`.
   */
  function renderTable() {
    const query = (searchInput ? searchInput.value : "").trim();
    const filtered = getFilteredRecords(query);

    // Actualiza la píldora con el total de registros visibles
    if (countPill) {
      countPill.textContent = `${filtered.length} ${filtered.length === 1 ? "registro" : "registros"}`;
    }

    // Cuenta cuántas columnas tiene el <thead> para ajustar el colspan del estado vacío
    const colCount = tableBody
      .closest("table")
      .querySelectorAll("thead th").length;

    // Si no hay datos (o la búsqueda no encontró coincidencias), muestra mensaje vacío
    if (filtered.length === 0) {
      const notFoundBadge = query
        ? `<div style="margin-bottom: 10px;"><span class="http-status-badge status-4xx">GET · 404 Not Found</span></div>`
        : "";
      tableBody.innerHTML = `
        <tr>
          <td colspan="${colCount}">
            <div class="empty-state">
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5"><circle cx="11" cy="11" r="8"/><line x1="21" y1="21" x2="16.65" y2="16.65"/></svg>
              ${notFoundBadge}
              <h3>${query ? "Sin resultados para tu búsqueda" : `No hay ${config.plural} registrados`}</h3>
              <p>${query ? `No se encontraron ${config.plural} para "${escapeHtml(query)}". Intenta con otro término.` : `Usa el formulario para crear el primer ${config.singular}.`}</p>
            </div>
          </td>
        </tr>
      `;
      return;
    }

    // Dibuja todas las filas usando `renderRow` de la configuración de la entidad
    tableBody.innerHTML = filtered
      .map((item) => `<tr>${config.renderRow(item, relationsData)}</tr>`)
      .join("");
  }

  /**
   * Carga desde JSON Server la colección principal y todas sus colecciones relacionadas
   * en paralelo usando `Promise.all`. Luego llena los <select> y dibuja la tabla.
   * @param {{ silent?: boolean }} options - Si `silent` es true, no reemplaza la retroalimentación
   *   HTTP recién mostrada por un POST/PATCH/DELETE.
   */
  async function loadData({ silent = false } = {}) {
    try {
      const relPromises = (config.relations || []).map(async (relName) => {
        const relRes = await api.getAll(relName);
        relationsData[relName] = relRes.data || [];
      });
      // Ejecuta la petición principal y las relacionadas al mismo tiempo
      const [mainRes] = await Promise.all([
        api.getAll(entityName),
        ...relPromises,
      ]);
      records = mainRes.data || [];
      setApiStatus(true); // Marca conexión exitosa en el sidebar

      // Si la entidad tiene selects dependientes (cursos, matriculas, calificaciones), los llena
      if (config.populateSelects) {
        config.populateSelects(form, relationsData);
      }
      renderTable();

      if (!silent) {
        const total = records.length;
        showHttpFeedback({
          method: mainRes.method,
          status: mainRes.status,
          statusText: mainRes.statusText,
          endpoint: mainRes.endpoint,
          message: `Consulta de ${config.plural} completada (${total} ${total === 1 ? "registro" : "registros"}).`,
        });
      }
    } catch (err) {
      // Si json-server está apagado o devuelve error, muestra el estado offline y el código HTTP
      console.error(err);
      setApiStatus(false);
      reportHttpError(err, "GET", `/${entityName}`, `consultar ${config.plural}`);
    }
  }

  registerHttpRefreshHandler(() => loadData({ silent: false }));

  // --- Evento SUBMIT del formulario (Crear o Actualizar) ---
  form.addEventListener("submit", async (e) => {
    e.preventDefault(); // Evita que el navegador recargue la página
    const payload = config.readForm(form);
    submitBtn.disabled = true; // Deshabilita el botón mientras se procesa para evitar doble envío

    const isEditing = editingId !== null;
    const targetId = editingId;

    try {
      if (isEditing) {
        // Modo edición -> PATCH (normalmente 200 OK)
        const res = await api.update(entityName, targetId, payload);
        showHttpFeedback({
          method: res.method,
          status: res.status,
          statusText: res.statusText,
          endpoint: res.endpoint,
          message: `Registro de ${config.singular} #${targetId} actualizado correctamente.`,
        });
      } else {
        // Modo creación -> POST (normalmente 201 Created)
        const res = await api.create(entityName, payload);
        const createdId =
          res.data && res.data.id !== undefined ? ` (ID: ${res.data.id})` : "";
        showHttpFeedback({
          method: res.method,
          status: res.status,
          statusText: res.statusText,
          endpoint: res.endpoint,
          message: `Nuevo ${config.singular} registrado correctamente${createdId}.`,
        });
      }
      resetFormMode(); // Vuelve a modo creación y limpia el formulario
      await loadData({ silent: true }); // Refresca la tabla manteniendo visible el resultado del POST/PATCH
    } catch (err) {
      console.error(err);
      const method = isEditing ? "PATCH" : "POST";
      const endpoint = isEditing
        ? `/${entityName}/${encodeURIComponent(targetId)}`
        : `/${entityName}`;
      const action = isEditing
        ? `actualizar ${config.singular}`
        : `registrar ${config.singular}`;
      reportHttpError(err, method, endpoint, action);
    } finally {
      submitBtn.disabled = false; // Reactiva el botón haya salido bien o mal
    }
  });

  // --- Evento CLICK del botón "Cancelar" en modo edición ---
  if (cancelEditBtn) {
    cancelEditBtn.addEventListener("click", () => {
      resetFormMode();
      showToast("Edición cancelada.", "info");
    });
  }

  // --- Evento INPUT / ENTER del buscador (consulta GET al servidor con soporte 200 OK / 404 Not Found) ---
  let searchDebounceTimer = null;
  let searchRequestSeq = 0;

  async function executeSearchQuery(rawQuery) {
    const query = (rawQuery || "").trim();
    const currentSeq = ++searchRequestSeq;

    if (!query) {
      await loadData({ silent: false });
      return;
    }

    try {
      const mainRes = await api.getAll(entityName);
      if (currentSeq !== searchRequestSeq) return; // Descarta respuestas obsoletas

      records = mainRes.data || [];
      setApiStatus(true);
      renderTable();

      const filtered = getFilteredRecords(query);
      if (filtered.length > 0) {
        showHttpFeedback({
          method: mainRes.method,
          status: mainRes.status,
          statusText: mainRes.statusText,
          endpoint: `/${entityName}?q=${encodeURIComponent(query)}`,
          message: `Búsqueda de ${config.plural} completada: ${filtered.length} ${filtered.length === 1 ? "coincidencia" : "coincidencias"} para "${query}".`,
        });
        return;
      }

      // Sin coincidencias: consulta directa al recurso en JSON Server para obtener 404 Not Found real
      try {
        const directRes = await api.getById(entityName, query);
        if (currentSeq !== searchRequestSeq) return;
        if (directRes.data) {
          showHttpFeedback({
            method: directRes.method,
            status: directRes.status,
            statusText: directRes.statusText,
            endpoint: directRes.endpoint,
            message: `Registro de ${config.singular} encontrado para "${query}".`,
          });
        }
      } catch (notFoundErr) {
        if (currentSeq !== searchRequestSeq) return;
        if (notFoundErr instanceof ApiError) {
          setApiStatus(true);
          showHttpFeedback({
            method: notFoundErr.method || "GET",
            status: notFoundErr.status,
            statusText: notFoundErr.statusText,
            endpoint: notFoundErr.endpoint,
            message: `No se encontraron ${config.plural} para "${query}" (${formatHttpStatus(notFoundErr.status, notFoundErr.statusText)}).`,
          });
        } else {
          setApiStatus(false);
          reportHttpError(
            notFoundErr,
            "GET",
            `/${entityName}/${encodeURIComponent(query)}`,
            `buscar ${config.plural}`,
          );
        }
      }
    } catch (err) {
      if (currentSeq !== searchRequestSeq) return;
      console.error(err);
      if (err instanceof ApiError) {
        setApiStatus(true);
      } else {
        setApiStatus(false);
      }
      reportHttpError(err, "GET", `/${entityName}`, `buscar ${config.plural}`);
    }
  }

  if (searchInput) {
    searchInput.addEventListener("input", () => {
      renderTable(); // Filtrado inmediato en pantalla
      clearTimeout(searchDebounceTimer);
      searchDebounceTimer = setTimeout(() => {
        executeSearchQuery(searchInput.value);
      }, 450);
    });

    searchInput.addEventListener("keydown", (e) => {
      if (e.key === "Enter") {
        e.preventDefault();
        clearTimeout(searchDebounceTimer);
        executeSearchQuery(searchInput.value);
      }
    });
  }

  // --- Delegación de eventos CLICK en la tabla (Editar y Eliminar) ---
  // En lugar de agregar un listener por cada botón, escuchamos un solo clic en `tableBody`
  // y buscamos el botón más cercano con `data-action`.
  tableBody.addEventListener("click", async (e) => {
    const btn = e.target.closest("button[data-action]");
    if (!btn) return;
    const action = btn.dataset.action; // "edit" o "delete"
    const id = btn.dataset.id; // ID del registro en esa fila

    if (action === "edit") {
      // Consulta el registro actualizado en el servidor (GET /:id -> 200 OK o 404 Not Found)
      try {
        const res = await api.getById(entityName, id);
        if (res.data) {
          enterEditMode(res.data);
          showHttpFeedback({
            method: res.method,
            status: res.status,
            statusText: res.statusText,
            endpoint: res.endpoint,
            message: `Registro de ${config.singular} #${id} cargado para edición.`,
          });
        }
      } catch (err) {
        console.error(err);
        if (!(err instanceof ApiError)) setApiStatus(false);
        reportHttpError(
          err,
          "GET",
          `/${entityName}/${encodeURIComponent(id)}`,
          `consultar ${config.singular} #${id}`,
        );
      }
    } else if (action === "delete") {
      // Pide confirmación antes de borrar
      const confirmed = await showConfirmModal(
        `Eliminar ${config.singular}`,
        `¿Estás seguro de que deseas eliminar este registro (ID: ${id})? Esta acción no se puede deshacer.`,
      );
      if (!confirmed) return;

      try {
        const res = await api.remove(entityName, id); // Envía DELETE al servidor
        // Si justo se estaba editando el registro eliminado, sale de modo edición
        if (String(editingId) === String(id)) resetFormMode();
        showHttpFeedback({
          method: res.method,
          status: res.status,
          statusText: res.statusText,
          endpoint: res.endpoint,
          message: `Registro de ${config.singular} #${id} eliminado correctamente.`,
        });
        await loadData({ silent: true }); // Refresca la tabla manteniendo visible el resultado del DELETE
      } catch (err) {
        console.error(err);
        reportHttpError(
          err,
          "DELETE",
          `/${entityName}/${encodeURIComponent(id)}`,
          `eliminar ${config.singular}`,
        );
      }
    }
  });

  // Arranque inicial de la página: limpia el formulario y trae los datos del servidor
  resetFormMode();
  await loadData();
}

// ============================================================================
// 7. CONTROLADOR DEL DASHBOARD (index.html)
// ============================================================================
/**
 * Carga en paralelo todas las colecciones para mostrar en index.html:
 * - El conteo individual en cada tarjeta.
 * - El total global de registros en la cabecera.
 * - El promedio general de notas de la colección `calificaciones`.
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
      // Dispara las 6 peticiones GET en paralelo
      const responses = await Promise.all(entities.map((e) => api.getAll(e)));
      setApiStatus(true);

      // Suma registros totales y actualiza cada contador `count-<entidad>`
      let totalRecords = 0;
      entities.forEach((entity, idx) => {
        const list = (responses[idx] && responses[idx].data) || [];
        totalRecords += list.length;
        const el = document.getElementById(`count-${entity}`);
        if (el) el.textContent = list.length;
      });

      const totalEl = document.getElementById("total-records");
      if (totalEl) totalEl.textContent = `${totalRecords} registros totales`;

      // Calcula el promedio de las calificaciones (índice 5 = "calificaciones")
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

// ============================================================================
// 8. CONTROLADOR DE LOGS DE ACTIVIDAD (logs.html)
// ============================================================================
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
  }

  async function refreshLogs() {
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

  // Escucha cambios en localStorage si hay otra pestaña abierta realizando operaciones
  window.addEventListener("storage", (e) => {
    if (e.key === ACTIVITY_LOGS_STORAGE_KEY) {
      refreshLogs();
    }
  });

  await refreshLogs();
}

// ============================================================================
// 9. AUTO-INICIALIZACIÓN AL CARGAR EL DOM
// ============================================================================
// Cuando el HTML termina de cargarse, lee el atributo `data-page` del <body>:
// - Si es "dashboard" (index.html) -> ejecuta initDashboard().
// - Si es "logs" (logs.html) -> ejecuta initLogsPage().
// - Si coincide con una clave de ENTITY_CONFIGS -> ejecuta initEntityPage(page).
document.addEventListener("DOMContentLoaded", () => {
  const page = document.body.dataset.page;
  if (page === "dashboard") {
    initDashboard();
  } else if (page === "logs") {
    initLogsPage();
  } else if (page && ENTITY_CONFIGS[page]) {
    initEntityPage(page);
  }
});
