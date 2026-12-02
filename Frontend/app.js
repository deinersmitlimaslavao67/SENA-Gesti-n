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
// 1. UTILIDADES HTTP (CRUD con fetch)
// ============================================================================
// Objeto que centraliza todas las llamadas a la API REST de json-server.
// Cada método es `async` (devuelve una Promesa) y lanza un Error si la respuesta
// HTTP no es exitosa (res.ok === false, por ejemplo 404 o 500).
const api = {
  /**
   * READ (Leer todos): obtiene el arreglo completo de una colección.
   * Ejemplo: api.getAll("programas") -> GET http://localhost:3000/programas
   */
  async getAll(entity) {
    const res = await fetch(`${API_BASE}/${entity}`);
    if (!res.ok) throw new Error(`Error al cargar ${entity} (${res.status})`);
    return res.json(); // Convierte el cuerpo JSON de la respuesta en arreglo/objeto JS
  },

  /**
   * CREATE (Crear): envía un nuevo objeto para guardarlo en message.json.
   * json-server genera automáticamente un `id` si no se envía uno.
   * Ejemplo: api.create("programas", { nombre: "..." }) -> POST http://localhost:3000/programas
   */
  async create(entity, payload) {
    const res = await fetch(`${API_BASE}/${entity}`, {
      method: "POST",
      headers: { "Content-Type": "application/json" }, // Indica al servidor que enviamos JSON
      body: JSON.stringify(payload), // Serializa el objeto JS a texto JSON
    });
    if (!res.ok) throw new Error(`Error al crear registro (${res.status})`);
    return res.json();
  },

  /**
   * UPDATE (Actualizar parcialmente): modifica solo los campos enviados de un registro por su ID.
   * `encodeURIComponent(id)` protege la URL si el ID contiene caracteres especiales.
   * Ejemplo: api.update("programas", "1", { nombre: "..." }) -> PATCH http://localhost:3000/programas/1
   */
  async update(entity, id, payload) {
    const res = await fetch(`${API_BASE}/${entity}/${encodeURIComponent(id)}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    });
    if (!res.ok)
      throw new Error(`Error al actualizar registro (${res.status})`);
    return res.json();
  },

  /**
   * DELETE (Eliminar): borra un registro específico por su ID.
   * Ejemplo: api.remove("programas", "1") -> DELETE http://localhost:3000/programas/1
   */
  async remove(entity, id) {
    const res = await fetch(`${API_BASE}/${entity}/${encodeURIComponent(id)}`, {
      method: "DELETE",
    });
    if (!res.ok) throw new Error(`Error al eliminar registro (${res.status})`);
    return true;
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
 * Muestra una notificación flotante temporal (toast) en la esquina inferior derecha.
 * @param {string} message - Texto a mostrar.
 * @param {"success"|"error"|"info"} type - Define el color del borde según styles.css.
 */
function showToast(message, type = "success") {
  // Crea el contenedor de toasts la primera vez que se llama
  let container = document.getElementById("toast-container");
  if (!container) {
    container = document.createElement("div");
    container.id = "toast-container";
    container.className = "toast-container";
    document.body.appendChild(container);
  }

  // Crea el elemento toast con el mensaje seguro (textContent evita HTML)
  const toast = document.createElement("div");
  toast.className = `toast ${type}`;
  toast.textContent = message;
  container.appendChild(toast);

  // Después de 3.2 segundos inicia animación de salida y luego lo elimina del DOM
  setTimeout(() => {
    toast.style.opacity = "0";
    toast.style.transform = "translateY(8px)";
    toast.style.transition = "opacity 200ms, transform 200ms";
    setTimeout(() => toast.remove(), 220);
  }, 3200);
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
];

/**
 * Inserta el HTML del menú lateral dentro de `<aside id="sidebar">` en la página actual
 * y configura el botón hamburguesa y el fondo oscuro para pantallas móviles.
 */
function mountSidebar(activeKey) {
  const sidebarEl = document.getElementById("sidebar");
  if (!sidebarEl) return;

  // Genera los enlaces y agrega el subtítulo "Entidades" antes del segundo elemento
  const linksHtml = NAV_ITEMS.map((item, idx) => {
    const section =
      idx === 1 ? `<div class="nav-section-label">Entidades</div>` : "";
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
   * Filtra `records` según el texto del buscador y vuelve a dibujar las filas en `<tbody>`.
   */
  function renderTable() {
    const query = (searchInput ? searchInput.value : "").trim().toLowerCase();
    const filtered = query
      ? records.filter((item) =>
          config.searchText(item, relationsData).toLowerCase().includes(query),
        )
      : records;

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
      tableBody.innerHTML = `
        <tr>
          <td colspan="${colCount}">
            <div class="empty-state">
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5"><circle cx="11" cy="11" r="8"/><line x1="21" y1="21" x2="16.65" y2="16.65"/></svg>
              <h3>${query ? "Sin resultados para tu búsqueda" : `No hay ${config.plural} registrados`}</h3>
              <p>${query ? "Intenta con otro término de búsqueda." : `Usa el formulario para crear el primer ${config.singular}.`}</p>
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
   */
  async function loadData() {
    try {
      const relPromises = (config.relations || []).map(async (relName) => {
        relationsData[relName] = await api.getAll(relName);
      });
      // Ejecuta la petición principal y las relacionadas al mismo tiempo
      const [mainData] = await Promise.all([
        api.getAll(entityName),
        ...relPromises,
      ]);
      records = mainData;
      setApiStatus(true); // Marca conexión exitosa en el sidebar

      // Si la entidad tiene selects dependientes (cursos, matriculas, calificaciones), los llena
      if (config.populateSelects) {
        config.populateSelects(form, relationsData);
      }
      renderTable();
    } catch (err) {
      // Si json-server está apagado o devuelve error, muestra el estado offline
      console.error(err);
      setApiStatus(false);
      showToast(
        "No se pudo conectar con JSON Server en localhost:3000",
        "error",
      );
    }
  }

  // --- Evento SUBMIT del formulario (Crear o Actualizar) ---
  form.addEventListener("submit", async (e) => {
    e.preventDefault(); // Evita que el navegador recargue la página
    const payload = config.readForm(form);
    submitBtn.disabled = true; // Deshabilita el botón mientras se procesa para evitar doble envío

    try {
      if (editingId !== null) {
        // Modo edición -> PATCH
        await api.update(entityName, editingId, payload);
        showToast(`Registro actualizado correctamente.`);
      } else {
        // Modo creación -> POST
        await api.create(entityName, payload);
        showToast(`Nuevo registro creado correctamente.`);
      }
      resetFormMode(); // Vuelve a modo creación y limpia el formulario
      await loadData(); // Recarga los datos actualizados desde el servidor
    } catch (err) {
      console.error(err);
      showToast(err.message || "Ocurrió un error al guardar.", "error");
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

  // --- Evento INPUT del buscador (filtra en tiempo real sin llamar a la API) ---
  if (searchInput) {
    searchInput.addEventListener("input", renderTable);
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
      // Busca el registro en memoria y lo carga en el formulario
      const item = records.find((r) => String(r.id) === String(id));
      if (item) enterEditMode(item);
    } else if (action === "delete") {
      // Pide confirmación antes de borrar
      const confirmed = await showConfirmModal(
        `Eliminar ${config.singular}`,
        `¿Estás seguro de que deseas eliminar este registro (ID: ${id})? Esta acción no se puede deshacer.`,
      );
      if (!confirmed) return;

      try {
        await api.remove(entityName, id); // Envía DELETE al servidor
        // Si justo se estaba editando el registro eliminado, sale de modo edición
        if (String(editingId) === String(id)) resetFormMode();
        showToast("Registro eliminado correctamente.");
        await loadData(); // Refresca la tabla
      } catch (err) {
        console.error(err);
        showToast("No se pudo eliminar el registro.", "error");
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
  try {
    // Dispara las 6 peticiones GET en paralelo
    const results = await Promise.all(entities.map((e) => api.getAll(e)));
    setApiStatus(true);

    // Suma registros totales y actualiza cada contador `count-<entidad>`
    let totalRecords = 0;
    entities.forEach((entity, idx) => {
      const list = results[idx] || [];
      totalRecords += list.length;
      const el = document.getElementById(`count-${entity}`);
      if (el) el.textContent = list.length;
    });

    const totalEl = document.getElementById("total-records");
    if (totalEl) totalEl.textContent = `${totalRecords} registros totales`;

    // Calcula el promedio de las calificaciones (índice 5 = "calificaciones")
    const calificaciones = results[5] || [];
    const avgEl = document.getElementById("avg-nota");
    if (avgEl && calificaciones.length > 0) {
      const sum = calificaciones.reduce(
        (acc, c) => acc + (Number(c.nota) || 0),
        0,
      );
      avgEl.textContent = (sum / calificaciones.length).toFixed(2);
    }
  } catch (err) {
    console.error(err);
    setApiStatus(false);
  }
}

// ============================================================================
// 8. AUTO-INICIALIZACIÓN AL CARGAR EL DOM
// ============================================================================
// Cuando el HTML termina de cargarse, lee el atributo `data-page` del <body>:
// - Si es "dashboard" (index.html) -> ejecuta initDashboard().
// - Si coincide con una clave de ENTITY_CONFIGS -> ejecuta initEntityPage(page).
document.addEventListener("DOMContentLoaded", () => {
  const page = document.body.dataset.page;
  if (page === "dashboard") {
    initDashboard();
  } else if (page && ENTITY_CONFIGS[page]) {
    initEntityPage(page);
  }
});
