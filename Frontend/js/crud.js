/**
 * ============================================================================
 * CRUD.JS — Controlador genérico para las páginas de entidades
 * ============================================================================
 * Requiere: config.js, api.js, logger.js, ui.js, entities.js
 */

/**
 * Inicializa cualquiera de las 6 páginas de entidades (programas, aprendices,
 * instructores, cursos, matriculas o calificaciones).
 */
async function initEntityPage(entityName) {
  const config = ENTITY_CONFIGS[entityName];
  if (!config) return;

  mountSidebar(entityName);

  const form = document.getElementById("entity-form");
  const formCard = document.getElementById("form-card");
  const formTitle = document.getElementById("form-title");
  const submitBtn = document.getElementById("submit-btn");
  const cancelEditBtn = document.getElementById("cancel-edit-btn");
  const tableBody = document.getElementById("table-body");
  const searchInput = document.getElementById("search-input");
  const countPill = document.getElementById("record-count");

  let records = [];
  let relationsData = {};
  let editingId = null;

  const newPrefix =
    config.singular.endsWith("a") || config.singular.endsWith("ión")
      ? "Nueva"
      : "Nuevo";

  // Convierte el #form-card en un modal desplegable para que no ocupe espacio fijo
  // y la tabla pueda aprovechar el 100% del ancho disponible.
  let formModalBackdrop = document.getElementById("form-modal-backdrop");
  if (formCard && !formModalBackdrop) {
    formModalBackdrop = document.createElement("div");
    formModalBackdrop.id = "form-modal-backdrop";
    formModalBackdrop.className = "form-modal-backdrop";
    formModalBackdrop.setAttribute("role", "dialog");
    formModalBackdrop.setAttribute("aria-modal", "true");
    formModalBackdrop.appendChild(formCard);
    document.body.appendChild(formModalBackdrop);

    // Botón cerrar (X) en la cabecera del formulario
    const cardHeader = formCard.querySelector(".card-header");
    if (cardHeader && !cardHeader.querySelector("#close-form-modal-btn")) {
      const headerRight = document.createElement("div");
      headerRight.className = "form-header-actions";
      const editBadge = cardHeader.querySelector(".edit-badge");
      if (editBadge) headerRight.appendChild(editBadge);

      const closeBtn = document.createElement("button");
      closeBtn.type = "button";
      closeBtn.id = "close-form-modal-btn";
      closeBtn.className = "btn-close-modal";
      closeBtn.title = "Cerrar formulario";
      closeBtn.setAttribute("aria-label", "Cerrar formulario");
      closeBtn.innerHTML = `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2"><line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/></svg>`;
      headerRight.appendChild(closeBtn);
      cardHeader.appendChild(headerRight);
    }
  }

  function openFormModal() {
    if (!formModalBackdrop) return;
    formModalBackdrop.classList.add("open");
    document.body.classList.add("modal-open");
    setTimeout(() => {
      const firstInput = form.querySelector(
        "input:not([type='hidden']):not([type='checkbox']), select, textarea",
      );
      if (firstInput) firstInput.focus();
    }, 60);
  }

  function closeFormModal() {
    if (!formModalBackdrop) return;
    formModalBackdrop.classList.remove("open");
    document.body.classList.remove("modal-open");
  }

  // Botón principal "+ Nuevo/Nueva <entidad>" en la barra superior
  const topbarActions = document.querySelector(".topbar-actions");
  if (topbarActions && !document.getElementById("open-create-form-btn")) {
    const createBtn = document.createElement("button");
    createBtn.type = "button";
    createBtn.id = "open-create-form-btn";
    createBtn.className = "btn btn-primary btn-create-trigger";
    createBtn.innerHTML = `
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4"><line x1="12" y1="5" x2="12" y2="19"/><line x1="5" y1="12" x2="19" y2="12"/></svg>
      <span>${newPrefix} ${config.singular}</span>
    `;
    createBtn.addEventListener("click", () => {
      resetFormMode();
      openFormModal();
    });
    topbarActions.appendChild(createBtn);
  }

  const closeModalBtn = document.getElementById("close-form-modal-btn");
  if (closeModalBtn) {
    closeModalBtn.addEventListener("click", () => {
      closeFormModal();
      resetFormMode();
    });
  }

  if (formModalBackdrop) {
    formModalBackdrop.addEventListener("click", (e) => {
      if (e.target === formModalBackdrop) {
        closeFormModal();
        resetFormMode();
      }
    });
  }

  document.addEventListener("keydown", (e) => {
    if (
      e.key === "Escape" &&
      formModalBackdrop &&
      formModalBackdrop.classList.contains("open")
    ) {
      closeFormModal();
      resetFormMode();
    }
  });

  function resetFormMode() {
    editingId = null;
    form.reset();
    if (typeof refreshCharacterCounters === "function") {
      refreshCharacterCounters(form);
    }
    if (formCard) formCard.classList.remove("editing");
    if (formTitle) formTitle.textContent = `${newPrefix} ${config.singular}`;
    if (submitBtn) submitBtn.textContent = "Guardar registro";
    if (cancelEditBtn) cancelEditBtn.style.display = "inline-flex";
  }

  function enterEditMode(item) {
    editingId = item.id;
    config.fillForm(form, item);
    if (typeof refreshCharacterCounters === "function") {
      refreshCharacterCounters(form);
    }
    if (formCard) formCard.classList.add("editing");
    if (formTitle)
      formTitle.textContent = `Editar ${config.singular} #${item.id}`;
    if (submitBtn) submitBtn.textContent = "Actualizar cambios";
    if (cancelEditBtn) cancelEditBtn.style.display = "inline-flex";
    openFormModal();
  }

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

  function renderTable() {
    const query = (searchInput ? searchInput.value : "").trim();
    const filtered = getFilteredRecords(query);

    if (countPill) {
      countPill.textContent = `${filtered.length} ${filtered.length === 1 ? "registro" : "registros"}`;
    }

    const colCount = tableBody
      .closest("table")
      .querySelectorAll("thead th").length;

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

    tableBody.innerHTML = filtered
      .map((item) => `<tr>${config.renderRow(item, relationsData)}</tr>`)
      .join("");
    if (typeof applyMobileTableLabels === "function") {
      applyMobileTableLabels(tableBody);
    }
  }

  async function loadData({ silent = false } = {}) {
    if (!silent && records.length === 0 && typeof renderTableSkeleton === "function") {
      const colCount = tableBody.closest("table").querySelectorAll("thead th").length;
      renderTableSkeleton(tableBody, colCount, 4);
    }
    try {
      const relPromises = (config.relations || []).map(async (relName) => {
        const relRes = await api.getAll(relName);
        relationsData[relName] = relRes.data || [];
      });
      const [mainRes] = await Promise.all([
        api.getAll(entityName),
        ...relPromises,
      ]);
      records = mainRes.data || [];
      setApiStatus(true);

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
      console.error(err);
      setApiStatus(false);
      reportHttpError(err, "GET", `/${entityName}`, `consultar ${config.plural}`);
    }
  }

  registerHttpRefreshHandler(() => loadData({ silent: false }));

  // --- SUBMIT del formulario (POST / PATCH) ---
  form.addEventListener("submit", async (e) => {
    e.preventDefault();
    const payload = config.readForm(form);
    const isEditing = editingId !== null;
    const targetId = editingId;

    if (typeof validateBeforeSave === "function") {
      const validation = validateBeforeSave(entityName, payload, {
        records,
        relationsData,
        editingId,
      });
      if (!validation.valid) {
        const method = isEditing ? "PATCH" : "POST";
        const endpoint = isEditing
          ? `/${entityName}/${encodeURIComponent(targetId)}`
          : `/${entityName}`;
        showHttpFeedback({
          method,
          status: validation.status,
          statusText: validation.statusText,
          endpoint,
          message: validation.message,
        });
        return;
      }
    }

    submitBtn.disabled = true;

    try {
      if (isEditing) {
        const res = await api.update(entityName, targetId, payload);
        showHttpFeedback({
          method: res.method,
          status: res.status,
          statusText: res.statusText,
          endpoint: res.endpoint,
          message: `Registro de ${config.singular} #${targetId} actualizado correctamente.`,
        });
      } else {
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
      closeFormModal();
      resetFormMode();
      await loadData({ silent: true });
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
      submitBtn.disabled = false;
    }
  });

  if (cancelEditBtn) {
    cancelEditBtn.addEventListener("click", () => {
      const wasEditing = editingId !== null;
      closeFormModal();
      resetFormMode();
      if (wasEditing) {
        showToast("Edición cancelada.", "info");
      }
    });
  }

  // --- Buscador (GET 200 OK / 404 Not Found) ---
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
      if (currentSeq !== searchRequestSeq) return;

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
      renderTable();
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

  // --- Acciones en tabla (Editar GET /:id y Eliminar DELETE /:id) ---
  tableBody.addEventListener("click", async (e) => {
    const btn = e.target.closest("button[data-action]");
    if (!btn) return;
    const action = btn.dataset.action;
    const id = btn.dataset.id;

    if (action === "edit") {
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
      const confirmed = await showConfirmModal(
        `Eliminar ${config.singular}`,
        `¿Estás seguro de que deseas eliminar este registro (ID: ${id})? Esta acción no se puede deshacer.`,
      );
      if (!confirmed) return;

      try {
        if (typeof validateBeforeDelete === "function") {
          const check = await validateBeforeDelete(entityName, id);
          if (!check.allowed) {
            setApiStatus(true);
            showHttpFeedback({
              method: "DELETE",
              status: check.status,
              statusText: check.statusText,
              endpoint: `/${entityName}/${encodeURIComponent(id)}`,
              message: check.message,
            });
            return;
          }
        }

        const res = await api.remove(entityName, id);
        if (String(editingId) === String(id)) resetFormMode();
        showHttpFeedback({
          method: res.method,
          status: res.status,
          statusText: res.statusText,
          endpoint: res.endpoint,
          message: `Registro de ${config.singular} #${id} eliminado correctamente.`,
        });
        await loadData({ silent: true });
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

  if (typeof attachCharacterCounters === "function") {
    attachCharacterCounters(form);
  }
  if (typeof applyAgeDateConstraints === "function") {
    applyAgeDateConstraints(form, entityName);
  }
  resetFormMode();
  await loadData();
}
