const form = document.getElementById('form');
const rows = document.getElementById('rows');
const errBox = document.getElementById('error');
const statusBox = document.getElementById('status');
const fields = form.elements;

function notice(element, message) {
  element.textContent = message;
  element.hidden = !message;
}

async function api(path, opts = {}) {
  const res = await fetch(`/api${path}`, { ...opts, headers: { 'Content-Type': 'application/json', 'X-Requested-With': 'seguimiento-links' } });
  if (res.status === 204) return null;
  const data = await res.json();
  if (!res.ok) throw new Error(data.error || 'Ocurrió un error');
  return data;
}

function cell(text) {
  const td = document.createElement('td');
  td.textContent = text;
  return td;
}

function button(text, onclick, className = '') {
  const b = document.createElement('button');
  b.type = 'button';
  b.textContent = text;
  b.className = className;
  b.onclick = onclick;
  return b;
}

function render(links) {
  document.getElementById('count').textContent = `${links.length} ${links.length === 1 ? 'enlace' : 'enlaces'}`;
  document.getElementById('empty').hidden = links.length > 0;
  rows.replaceChildren(...links.map((l) => {
    const a = document.createElement('a');
    a.href = l.shortUrl;
    a.textContent = l.shortUrl;
    a.target = '_blank';
    a.rel = 'noopener noreferrer';
    const linkTd = document.createElement('td');
    const meta = document.createElement('span');
    meta.className = 'link-meta';
    meta.textContent = `${l.type === 'whatsapp' ? 'WhatsApp' : 'Sitio web'} · ${l.active ? 'Activo' : 'Inactivo'}`;
    linkTd.append(a, meta);
    const actions = document.createElement('td');
    const actionGroup = document.createElement('div');
    actionGroup.className = 'actions';
    actionGroup.append(
      button('Copiar', async () => { try { await navigator.clipboard.writeText(l.shortUrl); notice(statusBox, 'Enlace copiado.'); } catch { notice(errBox, 'No se pudo copiar el enlace.'); } }),
      button('Historial', () => showHistory(l).catch((e) => notice(errBox, e.message))),
      button('Ver QR', () => window.open(`/api/links/${l.id}/qr`, '_blank', 'noopener')),
      button('QR PNG', () => (location.href = `/api/links/${l.id}/qr?download=1`)),
      button('QR SVG (imprenta)', () => (location.href = `/api/links/${l.id}/qr?download=1&format=svg`)),
      button(l.active ? 'Desactivar' : 'Activar', () => run(() => api(`/links/${l.id}`, { method: 'PATCH', body: JSON.stringify({ active: !l.active }) }))),
      button('Borrar', () => confirm('¿Borrar este enlace?') && run(() => api(`/links/${l.id}`, { method: 'DELETE' })), 'danger')
    );
    actions.append(actionGroup);
    const tr = document.createElement('tr');
    tr.append(linkTd, cell(l.label || l.target), cell(l.clicks), cell(l.qrScans), actions);
    return tr;
  }));
}

async function load() { render(await api('/links')); }
async function run(fn) {
  notice(errBox, '');
  notice(statusBox, '');
  try { await fn(); await load(); } catch (e) { notice(errBox, e.message); }
}
function toggleFields() {
  const isWa = fields.type.value === 'whatsapp';
  document.getElementById('phone-field').hidden = document.getElementById('message-field').hidden = !isWa;
  document.getElementById('url-field').hidden = isWa;
  fields.phone.required = isWa;
  fields.url.required = !isWa;
}
fields.type.onchange = toggleFields;
form.onsubmit = (e) => {
  e.preventDefault();
  const body = Object.fromEntries(new FormData(form));
  run(async () => { await api('/links', { method: 'POST', body: JSON.stringify(body) }); form.reset(); toggleFields(); notice(statusBox, 'Enlace creado correctamente.'); });
};
toggleFields();
load().catch((e) => notice(errBox, e.message));

const historyDialog = document.getElementById('history');
const dateFmt = new Intl.DateTimeFormat('es-CO', { dateStyle: 'medium', timeStyle: 'short' });
let historyLink = null;

// Medianoche local de hoy + N días: los rangos se calculan en la hora del navegador.
function dayStart(offset = 0) {
  const d = new Date();
  d.setHours(0, 0, 0, 0);
  d.setDate(d.getDate() + offset);
  return d;
}

const RANGES = {
  today: () => [dayStart(0), dayStart(1), 'Hoy'],
  yesterday: () => [dayStart(-1), dayStart(0), 'Ayer'],
  week: () => [dayStart(-6), dayStart(1), 'Últimos 7 días'],
  all: () => [null, null, 'Todo'],
};

async function loadHistory(from, to, label) {
  const params = new URLSearchParams();
  if (from) params.set('from', from.toISOString());
  if (to) params.set('to', to.toISOString());
  const { total, clicks } = await api(`/links/${historyLink.id}/clicks?${params}`);
  const qr = clicks.filter((c) => c.source === 'qr').length;
  document.getElementById('history-summary').textContent =
    `${label}: ${total} ${total === 1 ? 'visita' : 'visitas'}` +
    (total > clicks.length ? ` (mostrando las últimas ${clicks.length})` : ` · ${qr} por QR, ${clicks.length - qr} por enlace`);
  document.getElementById('history-list').replaceChildren(...clicks.map((c) => {
    const li = document.createElement('li');
    li.textContent = `${dateFmt.format(new Date(c.at))} · ${c.source === 'qr' ? 'QR' : 'Enlace'}`;
    return li;
  }));
  document.getElementById('history-empty').hidden = clicks.length > 0;
}

// Con el modal abierto, el aviso de error del panel queda tapado: se muestra dentro del diálogo.
function showHistoryError(e) {
  document.getElementById('history-summary').textContent = e.message;
}

function applyRange(key) {
  const [from, to, label] = RANGES[key]();
  loadHistory(from, to, label).catch(showHistoryError);
}

document.querySelectorAll('#history-filters [data-range]').forEach((b) => (b.onclick = () => applyRange(b.dataset.range)));
document.getElementById('history-apply').onclick = () => {
  const fromVal = document.getElementById('history-from').value;
  const toVal = document.getElementById('history-to').value;
  if (!fromVal && !toVal) return applyRange('all');
  // "YYYY-MM-DD" con hora explícita se interpreta en hora local; "Hasta" incluye ese día completo.
  const from = fromVal ? new Date(`${fromVal}T00:00`) : null;
  const to = toVal ? new Date(`${toVal}T00:00`) : null;
  if (to) to.setDate(to.getDate() + 1);
  loadHistory(from, to, `${fromVal || '…'} a ${toVal || '…'}`).catch(showHistoryError);
};

async function showHistory(l) {
  historyLink = l;
  document.getElementById('history-title').textContent = `Historial · ${l.label || l.slug}`;
  await loadHistory(...RANGES.all());
  historyDialog.showModal();
}
