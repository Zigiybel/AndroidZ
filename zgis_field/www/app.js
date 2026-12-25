'use strict';
/* ZGIS Field: offline-first field mapping. Data stays on the phone (localStorage). */
const $ = id => document.getElementById(id);
const Cap = window.Capacitor, P = (Cap && Cap.Plugins) || {};
const KEY = 'zgisfield.v1';
const COLORS = ['#ffd84d', '#ff7b7b', '#7bc8ff', '#c79bff', '#ffa94d', '#63e6be'];

// ---------- state ----------
let S = load();
function load() {
  try { const s = JSON.parse(localStorage.getItem(KEY)); if (s && s.layers) return s; } catch (e) {}
  return { layers: [{ id: 'field', name: 'Field data', color: '#84e8a0', visible: true, label: 'name', features: [] }], fields: ['name', 'category', 'notes'], n: 1 };
}
function save() {
  try { localStorage.setItem(KEY, JSON.stringify(S)); }
  catch (e) { toast('Storage is full. Export your data, then remove big layers.'); }
}
const field = () => S.layers.find(l => l.id === 'field');

// ---------- map ----------
const map = L.map('map', { zoomControl: false, worldCopyJump: true, zoomSnap: 0.5 }).setView([9.03, 38.74], 6);
L.control.scale({ imperial: false, position: 'bottomleft' }).addTo(map);
if (window.OfflineBase) { OfflineBase.init(map); try { OfflineBase.setTheme('black'); } catch (e) {} }
const BASE = {
  'OpenStreetMap': ['https://tile.openstreetmap.org/{z}/{x}/{y}.png', 19, '© OpenStreetMap contributors'],
  'Satellite (Esri)': ['https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}', 19, 'Tiles © Esri'],
  'Topographic': ['https://tile.opentopomap.org/{z}/{x}/{y}.png', 17, '© OpenTopoMap']
};
let baseLayer = null;
$('basemap').onchange = e => {
  if (baseLayer) { map.removeLayer(baseLayer); baseLayer = null; }
  const b = BASE[e.target.value];
  if (b) { baseLayer = L.tileLayer(b[0], { maxZoom: b[1], maxNativeZoom: b[1], attribution: b[2] }).addTo(map); baseLayer.bringToBack(); }
};

// ---------- helpers ----------
function toast(t, ms = 2600) { const el = $('toast'); el.textContent = t; el.classList.remove('hidden'); clearTimeout(toast.t); toast.t = setTimeout(() => el.classList.add('hidden'), ms); }
function hint(t) { const el = $('hint'); if (t) { el.textContent = t; el.classList.remove('hidden'); } else el.classList.add('hidden'); }
const esc = s => String(s == null ? '' : s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const R = 6371008.8, rad = d => d * Math.PI / 180;
function dist(a, b) {                       // haversine, metres; a,b = [lng,lat]
  const dLat = rad(b[1] - a[1]), dLng = rad(b[0] - a[0]);
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(rad(a[1])) * Math.cos(rad(b[1])) * Math.sin(dLng / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(h));
}
function lineLen(c) { let s = 0; for (let i = 1; i < c.length; i++) s += dist(c[i - 1], c[i]); return s; }
function ringArea(c) {                      // spherical excess approximation, m2
  let s = 0; const n = c.length;
  for (let i = 0; i < n; i++) { const p = c[i], q = c[(i + 1) % n]; s += rad(q[0] - p[0]) * (2 + Math.sin(rad(p[1])) + Math.sin(rad(q[1]))); }
  return Math.abs(s * R * R / 2);
}
const fmtLen = m => m >= 1000 ? (m / 1000).toFixed(3) + ' km' : m.toFixed(1) + ' m';
const fmtArea = a => a >= 1e6 ? (a / 1e6).toFixed(4) + ' km²' : a >= 1e4 ? (a / 1e4).toFixed(3) + ' ha' : a.toFixed(1) + ' m²';

// ---------- rendering ----------
const groups = {};
function dropGroup(id) { const g = groups[id]; if (!g) return; g.eachLayer(x => { if (x.unbindTooltip) x.unbindTooltip(); }); map.removeLayer(g); delete groups[id]; }
function render(id) {
  const l = S.layers.find(x => x.id === id); if (!l) return;
  dropGroup(id);
  if (!l.visible) return;
  const many = l.features.length > 1500;
  const g = L.geoJSON({ type: 'FeatureCollection', features: l.features }, {
    style: () => ({ color: l.color, weight: 3, fillOpacity: 0.25 }),
    pointToLayer: (f, ll) => L.circleMarker(ll, { radius: 8, color: '#06293a', weight: 2, fillColor: l.color, fillOpacity: 1 }),
    onEachFeature: (f, lyr) => {
      const t = l.label && f.properties && f.properties[l.label];
      if (t != null && t !== '' && !many) lyr.bindTooltip(String(t), { permanent: true, direction: f.geometry.type === 'Point' ? 'right' : 'center', className: 'zlabel' });
      lyr.on('click', e => { if (mode) return; L.DomEvent.stopPropagation(e); l.id === 'field' ? editFeature(f) : showProps(f); });
    }
  }).addTo(map);
  groups[id] = g;
}
function renderAll() { S.layers.forEach(l => render(l.id)); drawLayerList(); }
function showProps(f) {
  const p = f.properties || {};
  const rows = Object.keys(p).slice(0, 30).map(k => `<label>${esc(k)}</label><div>${esc(p[k])}</div>`).join('') || '<p class="small">No attributes.</p>';
  openForm(`<h3>Feature</h3>${rows}<div class="row" style="margin-top:14px"><button type="button" id="fx">Close</button></div>`, () => { $('fx').onclick = closeForm; });
}

// ---------- layer panel ----------
function drawLayerList() {
  const el = $('layers'); el.innerHTML = '';
  S.layers.forEach(l => {
    const d = document.createElement('div'); d.className = 'layer';
    const keys = new Set(); l.features.slice(0, 50).forEach(f => Object.keys(f.properties || {}).forEach(k => keys.add(k)));
    const opts = ['<option value="">No labels</option>'].concat([...keys].map(k => `<option ${l.label === k ? 'selected' : ''}>${esc(k)}</option>`)).join('');
    d.innerHTML = `<input type="checkbox" ${l.visible ? 'checked' : ''} aria-label="Show ${esc(l.name)}"><span class="nm">${esc(l.name)} (${l.features.length})</span><select aria-label="Label field">${opts}</select>` +
      '<button type="button" aria-label="Zoom to layer">⌖</button>' + (l.id === 'field' ? '' : '<button type="button" aria-label="Remove layer">🗑</button>');
    const [cb, sel] = [d.querySelector('input'), d.querySelector('select')], bs = d.querySelectorAll('button');
    cb.onchange = () => { l.visible = cb.checked; render(l.id); save(); };
    sel.onchange = () => { l.label = sel.value; render(l.id); save(); };
    bs[0].onclick = () => zoomTo(l);
    if (bs[1]) bs[1].onclick = () => { if (confirm('Remove layer "' + l.name + '"?')) { S.layers = S.layers.filter(x => x !== l); dropGroup(l.id); save(); drawLayerList(); } };
    el.appendChild(d);
  });
}
function zoomTo(l) { const g = groups[l.id]; if (g && g.getBounds().isValid()) { map.fitBounds(g.getBounds(), { maxZoom: 17, padding: [40, 40] }); $('panel').classList.add('hidden'); } else toast('Nothing to zoom to'); }
$('btnMenu').onclick = () => { drawLayerList(); $('panel').classList.remove('hidden'); };
$('btnClose').onclick = () => $('panel').classList.add('hidden');

// ---------- GPS ----------
let me = null, meDot = null, meAcc = null, watchId = null;
function onPos(lat, lng, acc) {
  me = { lat, lng, acc };
  const ll = [lat, lng];
  if (!meDot) { meDot = L.marker(ll, { icon: L.divIcon({ className: '', html: '<div class="gpsdot"></div>', iconSize: [16, 16], iconAnchor: [8, 8] }), interactive: false, zIndexOffset: 900 }).addTo(map); meAcc = L.circle(ll, { radius: acc, color: '#2b8cff', weight: 1, fillOpacity: 0.1, interactive: false }).addTo(map); }
  else { meDot.setLatLng(ll); meAcc.setLatLng(ll).setRadius(acc); }
  $('gpsinfo').textContent = `${lat.toFixed(5)}, ${lng.toFixed(5)}  ±${Math.round(acc)} m`;
}
async function startGps(center) {
  try {
    if (P.Geolocation) {
      const perm = await P.Geolocation.requestPermissions();
      if (perm.location === 'denied') { toast('Location permission denied'); return; }
      if (watchId == null) watchId = await P.Geolocation.watchPosition({ enableHighAccuracy: true }, (p, err) => { if (p) onPos(p.coords.latitude, p.coords.longitude, p.coords.accuracy || 0); });
    } else if (navigator.geolocation) {
      if (watchId == null) watchId = navigator.geolocation.watchPosition(p => onPos(p.coords.latitude, p.coords.longitude, p.coords.accuracy || 0), e => toast('GPS: ' + e.message), { enableHighAccuracy: true });
    } else { toast('GPS is not available'); return; }
    if (center) { const t = setInterval(() => { if (me) { clearInterval(t); map.setView([me.lat, me.lng], Math.max(map.getZoom(), 16)); } }, 300); setTimeout(() => clearInterval(t), 15000); }
  } catch (e) { toast('GPS error: ' + (e.message || e)); }
}
$('btnLocate').onclick = () => { if (me) map.setView([me.lat, me.lng], Math.max(map.getZoom(), 16)); startGps(true); };

// ---------- drawing and measuring ----------
let mode = null, verts = [], tmp = null, vtxMarkers = [];
function setMode(m) {
  mode = (mode === m) ? null : m; verts = [];
  clearTmp();
  ['Point', 'Line', 'Poly', 'Measure'].forEach(n => $('btn' + n).classList.toggle('on', mode === n.toLowerCase()));
  $('drawbar').classList.toggle('hidden', !mode);
  $('dFinish').textContent = mode === 'measure' ? 'Done' : 'Finish';
  hint(!mode ? '' : mode === 'point' ? 'Tap the map to place the point' : mode === 'measure' ? 'Tap points to measure distance and area' : 'Tap the map to add vertices, then Finish');
  if (mode) startGps(false);
}
function clearTmp() { if (tmp) { map.removeLayer(tmp); tmp = null; } vtxMarkers.forEach(m => map.removeLayer(m)); vtxMarkers = []; }
function redrawTmp() {
  clearTmp();
  const ll = verts.map(v => [v[1], v[0]]);
  vtxMarkers = ll.map(p => L.marker(p, { icon: L.divIcon({ className: '', html: '<div class="vtx"></div>', iconSize: [14, 14], iconAnchor: [7, 7] }), interactive: false }).addTo(map));
  if (ll.length > 1) tmp = (mode === 'poly' || (mode === 'measure' && ll.length > 2) ? L.polygon(ll, { color: '#ffd84d', weight: 3, dashArray: '6 6' }) : L.polyline(ll, { color: '#ffd84d', weight: 3, dashArray: '6 6' })).addTo(map);
  if (mode === 'measure') {
    let t = verts.length < 2 ? 'Tap points to measure' : 'Length ' + fmtLen(lineLen(verts));
    if (verts.length > 2) t += '  ·  Area ' + fmtArea(ringArea(verts)) + '  ·  Perimeter ' + fmtLen(lineLen(verts.concat([verts[0]])));
    hint(t);
  }
}
function addVertex(lng, lat) {
  if (mode === 'point') verts = [[lng, lat]]; else verts.push([lng, lat]);
  redrawTmp();
}
map.on('click', e => { if (mode) addVertex(e.latlng.lng, e.latlng.lat); });
$('btnPoint').onclick = () => setMode('point'); $('btnLine').onclick = () => setMode('line');
$('btnPoly').onclick = () => setMode('poly'); $('btnMeasure').onclick = () => setMode('measure');
$('dUndo').onclick = () => { verts.pop(); redrawTmp(); };
$('dCancel').onclick = () => setMode(mode);
$('dGps').onclick = () => { if (!me) { toast('Waiting for GPS…'); startGps(false); return; } addVertex(me.lng, me.lat); };
$('dFinish').onclick = () => {
  if (mode === 'measure') return setMode('measure');
  const need = mode === 'point' ? 1 : mode === 'line' ? 2 : 3;
  if (verts.length < need) return toast(`Add at least ${need} point${need > 1 ? 's' : ''}`);
  const geom = mode === 'point' ? { type: 'Point', coordinates: verts[0] } : mode === 'line' ? { type: 'LineString', coordinates: verts.slice() } : { type: 'Polygon', coordinates: [verts.concat([verts[0]])] };
  const m = mode; setMode(m);
  newFeature(geom);
};

// ---------- attribute form ----------
function openForm(html, after) { $('form').innerHTML = html; $('modal').classList.remove('hidden'); if (after) after(); }
function closeForm() { $('modal').classList.add('hidden'); $('form').innerHTML = ''; }
function geomInfo(g) {
  if (g.type === 'Point') return `Point ${g.coordinates[1].toFixed(6)}, ${g.coordinates[0].toFixed(6)}`;
  if (g.type === 'LineString') return 'Line ' + fmtLen(lineLen(g.coordinates));
  return 'Area ' + fmtArea(ringArea(g.coordinates[0].slice(0, -1)));
}
function formHtml(title, g, p) {
  const inputs = S.fields.map(k => `<label for="f_${esc(k)}">${esc(k)}</label>` + (k === 'notes' ? `<textarea id="f_${esc(k)}" rows="3" data-k="${esc(k)}">${esc(p[k])}</textarea>` : `<input type="text" id="f_${esc(k)}" data-k="${esc(k)}" value="${esc(p[k])}">`)).join('');
  return `<h3>${title}</h3><div class="small">${esc(geomInfo(g))}</div>${inputs}<div class="row" style="margin-top:14px"><button type="button" id="fCancel">Cancel</button><button type="submit" class="ok">Save</button></div>`;
}
function readForm() { const p = {}; document.querySelectorAll('#form [data-k]').forEach(e => p[e.dataset.k] = e.value.trim()); return p; }
function newFeature(geom) {
  openForm(formHtml('New feature', geom, {}), () => {
    $('fCancel').onclick = closeForm;
    $('form').onsubmit = ev => {
      ev.preventDefault();
      const p = readForm(); p.time = new Date().toISOString(); if (me) { p.gps_acc_m = Math.round(me.acc); }
      p.id = S.n++;
      field().features.push({ type: 'Feature', properties: p, geometry: geom });
      if (!field().visible) field().visible = true;
      save(); render('field'); closeForm(); toast('Saved');
    };
  });
}
function editFeature(f) {
  openForm(formHtml('Edit feature', f.geometry, f.properties || {}) .replace('<button type="button" id="fCancel">Cancel</button>', '<button type="button" id="fDel" class="danger" style="margin:0">Delete</button><button type="button" id="fCancel">Cancel</button>'), () => {
    $('fCancel').onclick = closeForm;
    $('fDel').onclick = () => { if (confirm('Delete this feature?')) { field().features = field().features.filter(x => x !== f); save(); render('field'); closeForm(); } };
    $('form').onsubmit = ev => { ev.preventDefault(); Object.assign(f.properties, readForm()); save(); render('field'); closeForm(); toast('Updated'); };
  });
}
$('modal').addEventListener('click', e => { if (e.target === $('modal')) closeForm(); });

// ---------- feature list, fields ----------
$('btnList').onclick = () => {
  $('panel').classList.add('hidden'); $('list').classList.remove('hidden');
  const el = $('items'); el.innerHTML = '';
  const fs = field().features;
  if (!fs.length) el.innerHTML = '<p class="small">No field features yet. Use Point, Line or Area to collect data.</p>';
  fs.slice().reverse().forEach(f => {
    const d = document.createElement('div'); d.className = 'it';
    d.innerHTML = `<b>${esc(f.properties.name || '(no name)')}</b><span>${esc(f.properties.category || '')} · ${esc(geomInfo(f.geometry))}</span><div class="row"><button type="button">Zoom</button><button type="button">Edit</button></div>`;
    const [z, ed] = d.querySelectorAll('button');
    z.onclick = () => { $('list').classList.add('hidden'); const b = L.geoJSON(f).getBounds(); map.fitBounds(b, { maxZoom: 18, padding: [60, 60] }); };
    ed.onclick = () => { $('list').classList.add('hidden'); editFeature(f); };
    el.appendChild(d);
  });
};
$('btnListClose').onclick = () => $('list').classList.add('hidden');
$('btnFields').onclick = () => {
  const v = prompt('Attribute fields for new features, separated by commas.\nExample: name, category, notes, owner, crop', S.fields.join(', '));
  if (v == null) return;
  const f = v.split(',').map(s => s.trim().replace(/\s+/g, '_')).filter(Boolean);
  if (f.length) { S.fields = [...new Set(f)]; save(); toast('Fields updated'); }
};
$('btnClear').onclick = () => { if (confirm('Delete ALL field data on this phone? Export first if you need it.')) { field().features = []; save(); render('field'); drawLayerList(); toast('Field data deleted'); } };

// ---------- import ----------
function csvParse(t) {
  const rows = []; let r = [], c = '', q = false;
  for (let i = 0; i < t.length; i++) {
    const ch = t[i];
    if (q) { if (ch === '"') { if (t[i + 1] === '"') { c += '"'; i++; } else q = false; } else c += ch; }
    else if (ch === '"') q = true;
    else if (ch === ',' || ch === ';' || ch === '\t') { r.push(c); c = ''; }
    else if (ch === '\n') { r.push(c); rows.push(r); r = []; c = ''; }
    else if (ch !== '\r') c += ch;
  }
  if (c || r.length) { r.push(c); rows.push(r); }
  return rows.filter(x => x.length > 1 || (x[0] || '').trim());
}
function csvToFeatures(t) {
  const rows = csvParse(t); if (rows.length < 2) throw new Error('CSV has no data rows');
  const h = rows[0].map(x => x.trim()), low = h.map(x => x.toLowerCase());
  const find = names => low.findIndex(x => names.includes(x));
  const ix = find(['lon', 'lng', 'long', 'longitude', 'x']), iy = find(['lat', 'latitude', 'y']);
  if (ix < 0 || iy < 0) throw new Error('CSV needs latitude and longitude columns (lat, lon)');
  const out = [];
  rows.slice(1).forEach(r => {
    const x = parseFloat(r[ix]), y = parseFloat(r[iy]); if (!isFinite(x) || !isFinite(y)) return;
    const p = {}; h.forEach((k, i) => { if (i !== ix && i !== iy) p[k] = r[i]; });
    out.push({ type: 'Feature', properties: p, geometry: { type: 'Point', coordinates: [x, y] } });
  });
  return out;
}
function kmlToFeatures(t) {
  const doc = new DOMParser().parseFromString(t, 'text/xml'); const out = [];
  const coords = s => s.trim().split(/\s+/).map(c => c.split(',').map(Number)).filter(c => c.length >= 2 && isFinite(c[0]) && isFinite(c[1])).map(c => [c[0], c[1]]);
  doc.querySelectorAll('Placemark').forEach(pm => {
    const p = {}; const nm = pm.querySelector('name'); if (nm) p.name = nm.textContent; const ds = pm.querySelector('description'); if (ds) p.description = ds.textContent;
    pm.querySelectorAll('Data').forEach(d => { const v = d.querySelector('value'); p[d.getAttribute('name')] = v ? v.textContent : ''; });
    const add = g => out.push({ type: 'Feature', properties: p, geometry: g });
    pm.querySelectorAll('Point > coordinates').forEach(e => { const c = coords(e.textContent); if (c[0]) add({ type: 'Point', coordinates: c[0] }); });
    pm.querySelectorAll('LineString > coordinates').forEach(e => { const c = coords(e.textContent); if (c.length > 1) add({ type: 'LineString', coordinates: c }); });
    pm.querySelectorAll('Polygon').forEach(pg => { const rings = []; pg.querySelectorAll('coordinates').forEach(e => { const c = coords(e.textContent); if (c.length > 3) rings.push(c); }); if (rings.length) add({ type: 'Polygon', coordinates: rings }); });
  });
  return out;
}
function geojsonToFeatures(o) {
  if (o.type === 'FeatureCollection') return o.features;
  if (o.type === 'Feature') return [o];
  return [{ type: 'Feature', properties: {}, geometry: o }];
}
$('file').onchange = async e => {
  for (const f of e.target.files) {
    try {
      const t = await f.text(), n = f.name.toLowerCase(); let feats;
      if (n.endsWith('.kml')) feats = kmlToFeatures(t);
      else if (n.endsWith('.csv') || n.endsWith('.txt')) feats = csvToFeatures(t);
      else feats = geojsonToFeatures(JSON.parse(t));
      feats = feats.filter(x => x && x.geometry);
      if (!feats.length) throw new Error('no features found');
      const keys = Object.keys(feats[0].properties || {});
      const l = { id: 'L' + Date.now() + Math.floor(Math.random() * 99), name: f.name.replace(/\.[^.]+$/, ''), color: COLORS[S.layers.length % COLORS.length], visible: true, label: keys.find(k => /^(name|label|id)$/i.test(k)) || '', features: feats };
      S.layers.push(l); save(); render(l.id); toast(`${l.name}: ${feats.length} features`); zoomTo(l);
    } catch (err) { toast(`${f.name}: ${err.message}`, 4000); }
  }
  e.target.value = ''; drawLayerList();
};

// ---------- export ----------
function wkt(g) {
  const pt = c => c[0] + ' ' + c[1];
  if (g.type === 'Point') return `POINT (${pt(g.coordinates)})`;
  if (g.type === 'LineString') return `LINESTRING (${g.coordinates.map(pt).join(', ')})`;
  return `POLYGON ((${g.coordinates[0].map(pt).join(', ')}))`;
}
function toCsv() {
  const fs = field().features, keys = [...new Set(['id', ...S.fields, 'time', 'gps_acc_m', ...fs.flatMap(f => Object.keys(f.properties))])];
  const q = v => { v = v == null ? '' : String(v); return /[",\n;]/.test(v) ? '"' + v.replace(/"/g, '""') + '"' : v; };
  const head = [...keys, 'type', 'lon', 'lat', 'length_m', 'area_m2', 'wkt'];
  const lines = fs.map(f => {
    const g = f.geometry; let lon = '', lat = '', len = '', area = '';
    if (g.type === 'Point') { lon = g.coordinates[0]; lat = g.coordinates[1]; }
    else if (g.type === 'LineString') { len = lineLen(g.coordinates).toFixed(2); lon = g.coordinates[0][0]; lat = g.coordinates[0][1]; }
    else { const r = g.coordinates[0].slice(0, -1); area = ringArea(r).toFixed(2); len = lineLen(g.coordinates[0]).toFixed(2); lon = r[0][0]; lat = r[0][1]; }
    return [...keys.map(k => q(f.properties[k])), g.type, lon, lat, len, area, q(wkt(g))].join(',');
  });
  return [head.join(','), ...lines].join('\n');
}
async function shareText(name, text, mime) {
  if (!field().features.length) return toast('No field data to export');
  try {
    if (P.Filesystem && P.Share) {
      const r = await P.Filesystem.writeFile({ path: name, data: text, directory: 'CACHE', encoding: 'utf8' });
      await P.Share.share({ title: name, url: r.uri, dialogTitle: 'Export ' + name });
    } else {
      const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([text], { type: mime })); a.download = name; document.body.appendChild(a); a.click(); a.remove();
    }
  } catch (e) { if (!/cancel/i.test(String(e.message || e))) toast('Export failed: ' + (e.message || e)); }
}
const stamp = () => new Date().toISOString().slice(0, 10);
$('expGeo').onclick = () => shareText(`zgis_field_${stamp()}.geojson`, JSON.stringify({ type: 'FeatureCollection', features: field().features }, null, 1), 'application/geo+json');
$('expCsv').onclick = () => shareText(`zgis_field_${stamp()}.csv`, toCsv(), 'text/csv');

// ---------- start ----------
renderAll();
const fb = groups.field && groups.field.getBounds(); if (fb && fb.isValid()) map.fitBounds(fb, { maxZoom: 16, padding: [40, 40] });
if ('serviceWorker' in navigator && location.protocol.startsWith('http')) navigator.serviceWorker.register('sw.js').catch(() => {});
window.__zf = { S, toCsv, csvToFeatures, kmlToFeatures, ringArea, lineLen };  // for tests
