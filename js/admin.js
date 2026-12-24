const { createClient } = window.supabase;
const db = createClient(window.FTE_CONFIG.url, window.FTE_CONFIG.key);

const ESTADOS = [
  { id: "todos", label: "Todas" },
  { id: "pendiente", label: "Pendiente" },
  { id: "en_revision", label: "En revisión" },
  { id: "aprobada", label: "Aprobada" },
  { id: "rechazada", label: "Rechazada" }
];

const FICHA_CAMPOS = "application_id, folio, nombre, negocio, telefono, redes_sociales, categoria_nombre, observaciones, estado, fecha_solicitud";

let filtro = "todos";
let filtroCategoria = "todas";
let solicitudes = [];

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
    .select(FICHA_CAMPOS)
    .order("fecha_solicitud", { ascending: false });

  if (filtro !== "todos") query = query.eq("estado", filtro);
  if (filtroCategoria !== "todas") query = query.eq("categoria_nombre", filtroCategoria);

  const { data, error } = await query;
  const status = document.getElementById("lista-status");
  if (error) {
    show(status, error.message, "err");
    return;
  }
  status.hidden = true;
  solicitudes = data;
  if (!data.length) {
    const row = document.createElement("tr");
    const cell = document.createElement("td");
    cell.colSpan = 5;
    cell.textContent = "No hay solicitudes con este filtro.";
    row.appendChild(cell);
    body.appendChild(row);
    return;
  }
  data.forEach((item) => {
    const row = document.createElement("tr");
    row.dataset.id = item.application_id;
    row.addEventListener("click", () => openFicha(item.application_id));
    [
      item.folio,
      item.nombre,
      item.negocio,
      item.telefono
    ].forEach((value) => {
      const cell = document.createElement("td");
      cell.textContent = value || "";
      row.appendChild(cell);
    });
    const state = document.createElement("td");
    const badge = document.createElement("span");
    badge.className = `estado ${item.estado || ""}`;
    badge.textContent = ESTADOS.find((option) => option.id === item.estado)?.label || item.estado || "";
    state.appendChild(badge);
    row.appendChild(state);
    body.appendChild(row);
  });
}

function openFicha(id) {
  const item = solicitudes.find((row) => row.application_id === id);
  if (!item) return;
  document.querySelectorAll("#solicitudes tbody tr").forEach((row) => {
    row.classList.toggle("is-open", row.dataset.id === id);
  });
  const ficha = document.getElementById("ficha");
  ficha.hidden = false;
  ficha.dataset.id = id;
  document.getElementById("ficha-folio").textContent = item.folio;
  document.getElementById("ficha-nombre").textContent = item.nombre;
  const datos = document.getElementById("ficha-datos");
  datos.replaceChildren();
  [
    ["Negocio", item.negocio],
    ["Teléfono", item.telefono],
    ["Instagram o redes", item.redes_sociales || "—"],
    ["Modalidad", item.categoria_nombre || "—"],
    ...(item.observaciones ? [["Cuál modalidad", item.observaciones]] : [])
  ].forEach(([label, value]) => {
    const term = document.createElement("dt");
    term.textContent = label;
    const detail = document.createElement("dd");
    detail.textContent = value || "";
    datos.append(term, detail);
  });
}

function celdaCsv(value) {
  let text = String(value ?? "");
  if (/^[=+\-@\t\r]/.test(text)) text = `'${text}`;
  return `"${text.replaceAll('"', '""')}"`;
}

function exportarCsv() {
  const headers = ["folio", "nombre", "telefono", "negocio", "redes", "modalidad", "cual_modalidad", "estado"];
  const lines = [headers.join(",")];
  solicitudes.forEach((item) => {
    const cells = [
      item.folio, item.nombre, item.telefono, item.negocio, item.redes_sociales, item.categoria_nombre, item.observaciones, item.estado
    ].map(celdaCsv);
    lines.push(cells.join(","));
  });
  const file = new Blob([lines.join("\n")], { type: "text/csv;charset=utf-8" });
  const link = document.createElement("a");
  link.href = URL.createObjectURL(file);
  link.download = "participantes-totoposte.csv";
  link.click();
  URL.revokeObjectURL(link.href);
}

function showView(name) {
  document.querySelectorAll(".side-nav button").forEach((button) => {
    button.setAttribute("aria-pressed", String(button.dataset.view === name));
  });
  document.querySelectorAll("[data-view-panel]").forEach((panel) => {
    panel.hidden = panel.dataset.viewPanel !== name;
  });
}

function renderFilters() {
  const bar = document.getElementById("filtros");
  bar.replaceChildren();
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
  loadDays(data.id);
}

async function loadDays(editionId) {
  const editor = document.getElementById("dias-editor");
  editor.replaceChildren();
  const { data, error } = await db
    .from("edition_days")
    .select("id, numero, fecha, titulo, resumen, publicado")
    .eq("edition_id", editionId)
    .order("numero");
  const status = document.getElementById("dias-status");
  if (error) {
    show(status, error.message, "err");
    return;
  }
  data.forEach((day) => {
    const block = document.createElement("article");
    block.className = "day-card";
    block.dataset.id = day.id;
    const header = document.createElement("header");
    const title = document.createElement("strong");
    title.textContent = day.titulo;
    const when = document.createElement("time");
    when.textContent = day.fecha || "Sin fecha";
    header.append(title, when);
    const area = document.createElement("textarea");
    area.rows = 6;
    area.placeholder = "Qué pasó este día";
    area.value = day.resumen;
    const publish = document.createElement("label");
    publish.className = "check";
    const box = document.createElement("input");
    box.type = "checkbox";
    box.checked = day.publicado;
    const caption = document.createElement("span");
    caption.textContent = "Publicar en la página";
    publish.append(box, caption);
    block.append(header, area, publish);
    editor.appendChild(block);
  });
}

const loginStatus = document.getElementById("login-status");

async function usuarioEsAdmin() {
  const { data, error } = await db.rpc("is_admin");
  return !error && data === true;
}

async function cerrarSesion() {
  await db.auth.signOut();
}

async function rechazarAcceso() {
  await cerrarSesion();
  document.getElementById("panel").hidden = true;
  document.getElementById("login").hidden = false;
  show(loginStatus, "Acceso no autorizado", "err");
}

async function entrarSiEsAdmin() {
  if (!(await usuarioEsAdmin())) {
    await rechazarAcceso();
    return false;
  }
  openPanel();
  return true;
}

document.getElementById("login-form").addEventListener("submit", async (event) => {
  event.preventDefault();
  const form = event.currentTarget;
  const button = form.querySelector("button[type=submit]");
  button.disabled = true;
  loginStatus.hidden = true;
  const { error } = await db.auth.signInWithPassword({
    email: form.correo.value,
    password: form.password.value
  });
  if (error) {
    show(loginStatus, "No se pudo entrar. Revisa el correo y la contraseña.", "err");
    button.disabled = false;
    return;
  }
  const entro = await entrarSiEsAdmin();
  if (!entro) button.disabled = false;
});

document.getElementById("salir").addEventListener("click", async () => {
  await cerrarSesion();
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
  show(status, error ? error.message : "Edición guardada", error ? "err" : "ok");
  if (!error) loadDays(form.dataset.id);
});

document.getElementById("dias-form").addEventListener("submit", async (event) => {
  event.preventDefault();
  const status = document.getElementById("dias-status");
  const blocks = [...document.querySelectorAll("#dias-editor article")];
  for (const block of blocks) {
    const { error } = await db
      .from("edition_days")
      .update({
        resumen: block.querySelector("textarea").value,
        publicado: block.querySelector("input").checked
      })
      .eq("id", block.dataset.id);
    if (error) {
      show(status, error.message, "err");
      return;
    }
  }
  show(status, "Días guardados", "ok");
});

document.getElementById("exportar").addEventListener("click", exportarCsv);

document.getElementById("filtro-categoria").addEventListener("change", (event) => {
  filtroCategoria = event.currentTarget.value;
  loadSolicitudes();
});

async function loadCategoryFilter() {
  const select = document.getElementById("filtro-categoria");
  const { data } = await db.from("categories").select("nombre").eq("activa", true).order("orden");
  (data || []).forEach((item) => {
    const option = document.createElement("option");
    option.value = item.nombre;
    option.textContent = item.nombre;
    select.appendChild(option);
  });
}

function openPanel() {
  document.getElementById("login").hidden = true;
  document.getElementById("panel").hidden = false;
  showView("edicion");
  renderFilters();
  loadCategoryFilter();
  loadEditionForm();
  loadSolicitudes();
}

document.querySelectorAll(".side-nav button").forEach((button) => {
  button.addEventListener("click", () => showView(button.dataset.view));
});

db.auth.getSession().then(async ({ data }) => {
  if (!data.session) return;
  await entrarSiEsAdmin();
});
