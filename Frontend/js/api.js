/**
 * ============================================================================
 * API.JS — Capa HTTP (CRUD con fetch + metadatos de código HTTP)
 * ============================================================================
 * Requiere: config.js
 */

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
