const { createClient } = window.supabase;
const db = createClient(window.FTE_CONFIG.url, window.FTE_CONFIG.key);

const ESTADOS = [
  { id: "todos", label: "Todas" },
  { id: "pendiente", label: "Pendiente" },
  { id: "en_revision", label: "En revisión" },
  { id: "aprobada", label: "Aprobada" },
  { id: "rechazada", label: "Rechazada" }
];

let filtro = "todos";

function show(el, text, kind) {
  el.hidden = false;
  el.className = kind;
  el.textContent = text;
}

async function loadSolicitudes() {
  const body = document.querySelector("#solicitudes tbody");
  body.replaceChildren();
  let query = db
    .from("admin_applications_view")
    .select("folio, nombre, negocio, categoria_nombre, municipio, estado, fecha_solicitud, edicion_anio")
    .order("fecha_solicitud", { ascending: false });

  if (filtro !== "todos") query = query.eq("estado", filtro);

  const { data, error } = await query;
  const status = document.getElementById("lista-status");
  if (error) {
    show(status, error.message, "err");
    return;
  }
  status.hidden = true;
  if (!data.length) {
    const row = document.createElement("tr");
    row.innerHTML = `<td colspan="6">[TEXTO: no hay solicitudes con este filtro]</td>`;
    body.appendChild(row);
    return;
  }
  data.forEach((item) => {
    const row = document.createElement("tr");
    const cells = [
      item.folio,
      item.nombre,
      item.negocio,
      item.categoria_nombre,
      item.estado,
      item.fecha_solicitud ? new Date(item.fecha_solicitud).toLocaleString("es-MX") : ""
    ];
    cells.forEach((value) => {
      const cell = document.createElement("td");
      cell.textContent = value || "";
      row.appendChild(cell);
    });
    body.appendChild(row);
  });
}

function renderFilters() {
  const bar = document.getElementById("filtros");
  ESTADOS.forEach((item) => {
    const button = document.createElement("button");
    button.type = "button";
    button.className = "btn";
    button.textContent = item.label;
    button.setAttribute("aria-pressed", String(item.id === filtro));
    button.addEventListener("click", () => {
      filtro = item.id;
      [...bar.children].forEach((child) => child.setAttribute("aria-pressed", "false"));
      button.setAttribute("aria-pressed", "true");
      loadSolicitudes();
    });
    bar.appendChild(button);
  });
}

async function loadEditionForm() {
  const { data, error } = await db
    .from("editions")
    .select("id, nombre, fecha_inicio, fecha_fin, ubicacion, convocatoria_abierta")
    .eq("es_actual", true)
    .maybeSingle();
  if (error || !data) return;
  const form = document.getElementById("edicion-form");
  form.dataset.id = data.id;
  form.fecha_inicio.value = data.fecha_inicio || "";
  form.fecha_fin.value = data.fecha_fin || "";
  form.ubicacion.value = data.ubicacion || "";
  form.convocatoria.checked = data.convocatoria_abierta === true;
  document.getElementById("edicion-actual").textContent = data.nombre;
}

document.getElementById("login-form").addEventListener("submit", async (event) => {
  event.preventDefault();
  const form = event.currentTarget;
  const { error } = await db.auth.signInWithPassword({
    email: form.correo.value,
    password: form.password.value
  });
  const status = document.getElementById("login-status");
  if (error) {
    show(status, error.message, "err");
    return;
  }
  document.getElementById("login").hidden = true;
  document.getElementById("panel").hidden = false;
  renderFilters();
  loadEditionForm();
  loadSolicitudes();
});

document.getElementById("salir").addEventListener("click", async () => {
  await db.auth.signOut();
  location.reload();
});

document.getElementById("edicion-form").addEventListener("submit", async (event) => {
  event.preventDefault();
  const form = event.currentTarget;
  const { error } = await db
    .from("editions")
    .update({
      fecha_inicio: form.fecha_inicio.value || null,
      fecha_fin: form.fecha_fin.value || null,
      ubicacion: form.ubicacion.value || null,
      convocatoria_abierta: form.convocatoria.checked
    })
    .eq("id", form.dataset.id);
  const status = document.getElementById("edicion-status");
  show(status, error ? error.message : "[TEXTO: edición guardada]", error ? "err" : "ok");
});

db.auth.getSession().then(({ data }) => {
  if (!data.session) return;
  document.getElementById("login").hidden = true;
  document.getElementById("panel").hidden = false;
  renderFilters();
  loadEditionForm();
  loadSolicitudes();
});
