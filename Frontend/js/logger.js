/**
 * ============================================================================
 * LOGGER.JS — Logs automáticos de actividad (JSON Server /logs + localStorage)
 * ============================================================================
 * Requiere: config.js, api.js
 */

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
