/**
 * ============================================================================
 * ENTITIES.JS — Configuración por entidad y botones de acción para tablas
 * ============================================================================
 * Requiere: ui.js (escapeHtml, parseIdValue)
 */

const ICON_EDIT = `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M11 4H4a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-7"/><path d="M18.5 2.5a2.121 2.121 0 0 1 3 3L12 15l-4 1 1-4 9.5-9.5z"/></svg>`;
const ICON_DELETE = `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><polyline points="3 6 5 6 21 6"/><path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"/><line x1="10" y1="11" x2="10" y2="17"/><line x1="14" y1="11" x2="14" y2="17"/></svg>`;

/**
 * Genera los botones de Editar y Eliminar para la última columna de cada fila.
 * En escritorio muestra iconos compactos; en móvil muestra icono + texto táctil.
 */
function renderActionButtons(id) {
  const safeId = escapeHtml(id);
  return `
    <div class="actions-cell">
      <button type="button" class="btn-icon edit" data-action="edit" data-id="${safeId}" title="Editar registro" aria-label="Editar registro">
        ${ICON_EDIT}
        <span class="btn-icon-label">Editar</span>
      </button>
      <button type="button" class="btn-icon delete" data-action="delete" data-id="${safeId}" title="Eliminar registro" aria-label="Eliminar registro">
        ${ICON_DELETE}
        <span class="btn-icon-label">Eliminar</span>
      </button>
    </div>
  `;
}

// Cada clave corresponde exactamente al nombre de la colección en message.json
// y al valor de `data-page` en su archivo HTML.
const ENTITY_CONFIGS = {
  // --------------------------------------------------------------------------
  // PROGRAMAS (programas.html -> /programas)
  // --------------------------------------------------------------------------
  programas: {
    singular: "programa",
    plural: "programas",
    relations: [],
    readForm(form) {
      return {
        nombre: form.nombre.value.trim(),
        codigo: form.codigo.value.trim().toUpperCase(),
        nivel: form.nivel.value,
        duracion: Number(form.duracion.value) || 0,
        estado: form.estado.checked,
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
  // APRENDICES (aprendices.html -> /aprendices)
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
        estado: form.estado.value,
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
  // INSTRUCTORES (instructores.html -> /instructores)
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
        fechaNacimiento: form.fechaNacimiento.value,
        especialidad: form.especialidad.value.trim(),
        estado: form.estado.checked,
      };
    },
    fillForm(form, item) {
      form.documento.value = item.documento || "";
      form.nombres.value = item.nombres || "";
      form.apellidos.value = item.apellidos || "";
      form.correo.value = item.correo || "";
      form.fechaNacimiento.value = item.fechaNacimiento || "";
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
        <td>${escapeHtml(item.fechaNacimiento || "—")}</td>
        <td><span class="badge badge-info">${escapeHtml(item.especialidad || "—")}</span></td>
        <td>${estadoBadge}</td>
        <td>${renderActionButtons(item.id)}</td>
      `;
    },
    searchText(item) {
      return `${item.documento || ""} ${item.nombres || ""} ${item.apellidos || ""} ${item.correo || ""} ${item.fechaNacimiento || ""} ${item.especialidad || ""}`;
    },
  },

  // --------------------------------------------------------------------------
  // CURSOS (cursos.html -> /cursos)
  // --------------------------------------------------------------------------
  cursos: {
    singular: "curso",
    plural: "cursos",
    relations: ["instructores"],
    populateSelects(form, rel) {
      const select = form.instructorId;
      const currentVal = select.value;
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
      form.instructorId.value =
        item.instructorId !== undefined ? String(item.instructorId) : "";
      form.estado.value = item.estado || "Disponible";
    },
    renderRow(item, rel) {
      const inst = (rel.instructores || []).find(
        (i) => String(i.id) === String(item.instructorId),
      );
      const instName = inst
        ? `${inst.nombres} ${inst.apellidos}`
        : `ID #${item.instructorId ?? "—"}`;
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
  // MATRÍCULAS (matriculas.html -> /matriculas)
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

      selAprendiz.innerHTML =
        `<option value="">Seleccione un aprendiz...</option>` +
        (rel.aprendices || [])
          .map(
            (a) =>
              `<option value="${escapeHtml(a.id)}">${escapeHtml(a.nombres)} ${escapeHtml(a.apellidos)} — ${escapeHtml(a.documento || "")}</option>`,
          )
          .join("");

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
  // CALIFICACIONES (calificaciones.html -> /calificaciones)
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
