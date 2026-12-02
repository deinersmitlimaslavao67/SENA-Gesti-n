/**
 * ============================================================================
 * VALIDATORS.JS — Contadores de caracteres, reglas de negocio e integridad
 * ============================================================================
 * Requiere: api.js
 */

/**
 * Crea contadores dinámicos ("0 / 80") para todos los inputs y textareas
 * de un formulario que definan el atributo `maxlength`.
 */
function attachCharacterCounters(form) {
  if (!form) return;
  const fields = form.querySelectorAll("input[maxlength], textarea[maxlength]");

  fields.forEach((field) => {
    const max = Number(field.getAttribute("maxlength"));
    if (!max || Number.isNaN(max)) return;

    const group = field.closest(".form-group");
    if (!group) return;

    let counter = group.querySelector(`.char-counter[data-for="${field.id}"]`);
    if (!counter) {
      counter = document.createElement("span");
      counter.className = "char-counter";
      counter.dataset.for = field.id;
      group.appendChild(counter);
    }

    const update = () => {
      const len = (field.value || "").length;
      counter.textContent = `${len} / ${max}`;
      counter.classList.toggle("near-limit", len >= Math.floor(max * 0.85) && len < max);
      counter.classList.toggle("at-limit", len >= max);
    };

    field.addEventListener("input", update);
    field.addEventListener("change", update);
    update();
  });
}

/**
 * Sincroniza todos los contadores de caracteres tras `form.reset()` o `fillForm()`.
 */
function refreshCharacterCounters(form) {
  if (!form) return;
  const fields = form.querySelectorAll("input[maxlength], textarea[maxlength]");
  fields.forEach((field) => {
    const max = Number(field.getAttribute("maxlength"));
    const group = field.closest(".form-group");
    if (!max || !group) return;
    const counter = group.querySelector(`.char-counter[data-for="${field.id}"]`);
    if (!counter) return;
    const len = (field.value || "").length;
    counter.textContent = `${len} / ${max}`;
    counter.classList.toggle("near-limit", len >= Math.floor(max * 0.85) && len < max);
    counter.classList.toggle("at-limit", len >= max);
  });
}

/**
 * Valida reglas de negocio y unicidad antes de enviar POST o PATCH al servidor.
 * Devuelve `{ valid: true }` o `{ valid: false, status, statusText, message }`.
 */
function validateBeforeSave(
  entityName,
  payload,
  { records = [], relationsData = {}, editingId = null } = {},
) {
  const isSameRecord = (item) =>
    editingId !== null && String(item.id) === String(editingId);

  const fail = (message, status = 400, statusText = "Bad Request") => ({
    valid: false,
    status,
    statusText,
    message,
  });

  const conflict = (message) => fail(message, 409, "Conflict");

  switch (entityName) {
    case "programas": {
      if (payload.nombre.length < 3 || payload.nombre.length > 80) {
        return fail("El nombre del programa debe tener entre 3 y 80 caracteres.");
      }
      if (payload.codigo.length < 2 || payload.codigo.length > 15) {
        return fail("El código del programa debe tener entre 2 y 15 caracteres.");
      }
      if (payload.duracion < 1 || payload.duracion > 60) {
        return fail("La duración del programa debe estar entre 1 y 60 meses.");
      }
      const dupCode = records.find(
        (p) =>
          !isSameRecord(p) &&
          String(p.codigo || "").toUpperCase() === payload.codigo.toUpperCase(),
      );
      if (dupCode) {
        return conflict(
          `Ya existe un programa registrado con el código "${payload.codigo}".`,
        );
      }
      break;
    }

    case "aprendices": {
      if (!/^\d{6,15}$/.test(payload.documento)) {
        return fail("El documento debe contener únicamente entre 6 y 15 dígitos.");
      }
      if (!/^\d{7,15}$/.test(payload.telefono)) {
        return fail("El teléfono debe contener únicamente entre 7 y 15 dígitos.");
      }
      if (payload.fechaNacimiento) {
        const today = new Date().toISOString().slice(0, 10);
        if (payload.fechaNacimiento > today) {
          return fail("La fecha de nacimiento no puede ser una fecha futura.");
        }
      }
      const dupDoc = records.find(
        (a) =>
          !isSameRecord(a) &&
          String(a.documento || "").trim() === payload.documento,
      );
      if (dupDoc) {
        return conflict(
          `Ya existe un aprendiz registrado con el documento ${payload.documento}.`,
        );
      }
      const dupMail = records.find(
        (a) =>
          !isSameRecord(a) &&
          String(a.correo || "").toLowerCase() === payload.correo.toLowerCase(),
      );
      if (dupMail) {
        return conflict(
          `El correo "${payload.correo}" ya está asociado a otro aprendiz.`,
        );
      }
      break;
    }

    case "instructores": {
      if (!/^\d{6,15}$/.test(payload.documento)) {
        return fail("El documento debe contener únicamente entre 6 y 15 dígitos.");
      }
      const dupDoc = records.find(
        (i) =>
          !isSameRecord(i) &&
          String(i.documento || "").trim() === payload.documento,
      );
      if (dupDoc) {
        return conflict(
          `Ya existe un instructor registrado con el documento ${payload.documento}.`,
        );
      }
      const dupMail = records.find(
        (i) =>
          !isSameRecord(i) &&
          String(i.correo || "").toLowerCase() === payload.correo.toLowerCase(),
      );
      if (dupMail) {
        return conflict(
          `El correo "${payload.correo}" ya está asociado a otro instructor.`,
        );
      }
      break;
    }

    case "cursos": {
      if (payload.horas < 1 || payload.horas > 1000) {
        return fail("La intensidad horaria debe estar entre 1 y 1000 horas.");
      }
      const inst = (relationsData.instructores || []).find(
        (i) => String(i.id) === String(payload.instructorId),
      );
      if (!inst) {
        return fail("Debes seleccionar un instructor válido para el curso.");
      }
      if (inst.estado === false && editingId === null) {
        return conflict(
          `El instructor ${inst.nombres} ${inst.apellidos} está inactivo y no puede ser asignado a un curso nuevo.`,
        );
      }
      break;
    }

    case "matriculas": {
      const apr = (relationsData.aprendices || []).find(
        (a) => String(a.id) === String(payload.aprendizId),
      );
      const cur = (relationsData.cursos || []).find(
        (c) => String(c.id) === String(payload.cursoId),
      );
      if (!apr) {
        return fail("Debes seleccionar un aprendiz válido.");
      }
      if (!cur) {
        return fail("Debes seleccionar un curso válido.");
      }
      if (editingId === null && apr.estado !== "Activo") {
        return conflict(
          `No se puede matricular a ${apr.nombres} ${apr.apellidos} porque su estado es "${apr.estado}".`,
        );
      }
      if (
        editingId === null &&
        (cur.estado === "Inactivo" || cur.estado === "Finalizado")
      ) {
        return conflict(
          `No se permiten matrículas en el curso "${cur.nombre}" porque su estado es "${cur.estado}".`,
        );
      }
      const dupMatricula = records.find(
        (m) =>
          !isSameRecord(m) &&
          String(m.aprendizId) === String(payload.aprendizId) &&
          String(m.cursoId) === String(payload.cursoId) &&
          m.estado === "Matriculado" &&
          payload.estado === "Matriculado",
      );
      if (dupMatricula) {
        return conflict(
          `${apr.nombres} ${apr.apellidos} ya se encuentra matriculado activamente en "${cur.nombre}".`,
        );
      }
      break;
    }

    case "calificaciones": {
      if (Number.isNaN(payload.nota) || payload.nota < 0 || payload.nota > 5) {
        return fail("La nota debe ser un valor numérico entre 0.0 y 5.0.");
      }
      const mat = (relationsData.matriculas || []).find(
        (m) => String(m.id) === String(payload.matriculaId),
      );
      if (!mat) {
        return fail("Debes seleccionar una matrícula válida.");
      }
      if (mat.estado === "Retirado") {
        return conflict(
          `No se puede registrar una calificación en la matrícula #${mat.id} porque el aprendiz está en estado "Retirado".`,
        );
      }
      break;
    }

    default:
      break;
  }

  return { valid: true };
}

/**
 * Verifica integridad referencial antes de permitir DELETE sobre un registro.
 * Consulta los datos actuales en JSON Server para evitar borrados huérfanos.
 * Devuelve `{ allowed: true }` o `{ allowed: false, status, statusText, message }`.
 */
async function validateBeforeDelete(entityName, id) {
  const block = (message) => ({
    allowed: false,
    status: 409,
    statusText: "Conflict",
    message,
  });

  if (entityName === "aprendices") {
    const res = await api.getAll("matriculas");
    const related = (res.data || []).filter(
      (m) => String(m.aprendizId) === String(id),
    );
    if (related.length > 0) {
      const activas = related.filter((m) => m.estado === "Matriculado").length;
      const detalle =
        activas > 0
          ? `tiene ${activas} matrícula(s) activa(s)`
          : `tiene ${related.length} matrícula(s) registrada(s) en el historial`;
      return block(
        `No se puede eliminar el aprendiz #${id} porque ${detalle}. Elimina primero sus matrículas asociadas.`,
      );
    }
  }

  if (entityName === "instructores") {
    const res = await api.getAll("cursos");
    const related = (res.data || []).filter(
      (c) => String(c.instructorId) === String(id),
    );
    if (related.length > 0) {
      return block(
        `No se puede eliminar el instructor #${id} porque tiene ${related.length} curso(s) asignado(s). Reasigna o elimina primero esos cursos.`,
      );
    }
  }

  if (entityName === "cursos") {
    const res = await api.getAll("matriculas");
    const related = (res.data || []).filter(
      (m) => String(m.cursoId) === String(id),
    );
    if (related.length > 0) {
      return block(
        `No se puede eliminar el curso #${id} porque tiene ${related.length} matrícula(s) asociada(s).`,
      );
    }
  }

  if (entityName === "matriculas") {
    const res = await api.getAll("calificaciones");
    const related = (res.data || []).filter(
      (c) => String(c.matriculaId) === String(id),
    );
    if (related.length > 0) {
      return block(
        `No se puede eliminar la matrícula #${id} porque tiene ${related.length} calificación(es) registrada(s).`,
      );
    }
  }

  return { allowed: true };
}
