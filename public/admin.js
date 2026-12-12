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
