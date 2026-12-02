/**
 * ============================================================================
 * CONFIG.JS — Constantes globales del sistema CRUD Académico
 * ============================================================================
 */

// URL base donde corre json-server (ejecutado desde la carpeta "server" con message.json).
const API_BASE = "http://localhost:3000";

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

// Configuración del almacenamiento local de logs de actividad
const ACTIVITY_LOGS_STORAGE_KEY = "sena_gestion_activity_logs";
const ACTIVITY_LOGS_MAX_LOCAL = 300;
