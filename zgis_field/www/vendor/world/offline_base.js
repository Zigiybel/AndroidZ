/* ZGIS built-in offline basemap: countries, regions, lakes, rivers, graticule and place labels.
   Data: Natural Earth (public domain), see world_data.js. Drawn below any online tile layer, so the map
   canvas is never empty, with or without internet. */
(function () {
  const W = window.ZGIS_WORLD;
  if (!W) return;
  const ST = {
    dark:  {ocean: '#0c1a25', land: '#1b2b37', border: '#52697a', admin: '#33495a', lake: '#0c1a25', river: '#1f5578',
            label: '#b4c5d1', halo: '#0c1a25', city: '#dbe6ec', grid: 'rgba(160,190,210,.10)'},
    light: {ocean: '#c9e1ee', land: '#f5f2e9', border: '#8d9ba6', admin: '#c8d0d6', lake: '#c9e1ee', river: '#86b7d6',
            label: '#42515c', halo: '#ffffff', city: '#2a3640', grid: 'rgba(40,70,90,.13)'}
  };
  ST.white = {ocean: '#ffffff', land: '#ffffff', border: '#5f6b76', admin: '#c3cad1', lake: '#ffffff', river: '#9db0bf',
              label: '#1d252c', halo: '#ffffff', city: '#1d252c', grid: 'rgba(0,0,0,.10)'};
  ST.black = {ocean: '#000000', land: '#000000', border: '#9aa4ad', admin: '#454d54', lake: '#000000', river: '#4c6070',
              label: '#e8edf0', halo: '#000000', city: '#ffffff', grid: 'rgba(255,255,255,.14)'};
  const OB = window.OfflineBase = {theme: 'white', enabled: true};
  let map, rend, countries, lakes, rivers, admin1, grid, labels, adminOn = false;
  const esc = s => String(s).replace(/[&<>]/g, c => ({'&': '&amp;', '<': '&lt;', '>': '&gt;'}[c]));
  const S = () => ST[OB.theme];
  const sty = {
    land: () => ({fillColor: S().land, fillOpacity: 1, color: S().border, weight: 0.9, opacity: 0.95}),
    lake: () => ({fillColor: S().lake, fillOpacity: 1, color: S().border, weight: 0.4, opacity: 0.5}),
    river: () => ({color: S().river, weight: 1, opacity: 0.95, fill: false}),
    admin: () => ({color: S().admin, weight: 0.8, opacity: 1, fill: false, dashArray: '4 3'}),
  };
  const countriesByPop = W.countries.features.map(f => f.properties).filter(p => p.lx != null)
    .sort((a, b) => (b.pop || 0) - (a.pop || 0));
  const placesSorted = W.places.slice().sort((a, b) => a[3] - b[3] || b[4] - a[4]);
  const adminLabels = W.admin1.features.map(f => f.properties).filter(p => p.lx != null && p.n);

  function layerOpts(kind) {
    return {renderer: rend, pane: 'ob', interactive: false, style: sty[kind]};
  }

  OB.init = function (m) {
    map = m;
    map.createPane('ob'); map.getPane('ob').style.zIndex = 150; map.getPane('ob').style.pointerEvents = 'none';
    map.createPane('obLabels'); map.getPane('obLabels').style.zIndex = 160; map.getPane('obLabels').style.pointerEvents = 'none';
    rend = L.canvas({pane: 'ob', padding: 0.4});
    countries = L.geoJSON(W.countries, layerOpts('land')).addTo(map);
    lakes = L.geoJSON(W.lakes, layerOpts('lake')).addTo(map);
    rivers = L.geoJSON(W.rivers, layerOpts('river')).addTo(map);
    admin1 = L.geoJSON(W.admin1, layerOpts('admin'));
    grid = L.layerGroup().addTo(map);
    labels = L.layerGroup().addTo(map);
    map.on('moveend zoomend', refresh);
    OB.setTheme(OB.theme);
  };

  OB.setTheme = function (name) {
    OB.theme = name;
    const s = S(), b = document.body.style;
    b.setProperty('--ob-label', s.label); b.setProperty('--ob-halo', s.halo); b.setProperty('--ob-city', s.city);
    if (!map) return;
    if (OB.enabled) map.getContainer().style.background = s.ocean;
    countries.setStyle(sty.land()); lakes.setStyle(sty.lake()); rivers.setStyle(sty.river()); admin1.setStyle(sty.admin());
    refresh();
  };

  OB.setEnabled = function (on) {
    OB.enabled = on;
    ['ob', 'obLabels'].forEach(p => map.getPane(p).style.display = on ? '' : 'none');
    map.getContainer().style.background = on ? S().ocean : (OB.theme === 'black' || OB.theme === 'dark' ? '#000000' : '#ffffff');
    if (on) refresh();
  };

  function gridStep(z) {
    const degPerPx = 360 / (256 * Math.pow(2, z));
    return [30, 15, 10, 5, 2, 1, 0.5, 0.25, 0.1, 0.05, 0.02, 0.01].find(s => s / degPerPx >= 120) || 0.005;
  }
  function drawGrid(z) {
    grid.clearLayers();
    const b = map.getBounds(), st = gridStep(z), o = {renderer: rend, pane: 'ob', interactive: false, color: S().grid, weight: 1};
    const lat0 = Math.max(-85, Math.floor(b.getSouth() / st) * st), lat1 = Math.min(85, Math.ceil(b.getNorth() / st) * st);
    const lng0 = Math.floor(b.getWest() / st) * st, lng1 = Math.ceil(b.getEast() / st) * st;
    for (let la = lat0; la <= lat1 + 1e-9; la += st) grid.addLayer(L.polyline([[la, lng0], [la, lng1]], o));
    for (let lo = lng0; lo <= lng1 + 1e-9; lo += st) grid.addLayer(L.polyline([[lat0, lo], [lat1, lo]], o));
  }

  function drawLabels(z) {
    labels.clearLayers();
    const bnd = map.getBounds().pad(0.03), placed = [], out = [];
    const inView = (la, lo) => bnd.contains([la, lo]);
    function add(la, lo, text, cls, dot) {
      if (!inView(la, lo)) return;
      const pt = map.latLngToContainerPoint([la, lo]);
      const w = text.length * (cls === 'ob-country' ? 8 : 6.4) + (dot ? 12 : 0), h = 14;
      const x0 = dot ? pt.x - 4 : pt.x - w / 2, x1 = x0 + w, y0 = pt.y - h / 2, y1 = pt.y + h / 2;
      for (const q of placed) if (x0 < q[2] && x1 > q[0] && y0 < q[3] && y1 > q[1]) return;
      placed.push([x0, y0, x1, y1]);
      out.push(L.marker([la, lo], {pane: 'obLabels', interactive: false, keyboard: false,
        icon: L.divIcon({className: 'ob-label ' + cls, html: (dot ? '<i></i>' : '') + esc(text), iconSize: [0, 0]})}));
    }
    for (const p of placesSorted) {                        // national capitals take priority over everything else
      if (p[4] !== 1) continue;
      if (p[3] > z + 0.2) break;
      add(p[1], p[0], p[2], 'ob-city ob-cap', true);
    }
    if (z >= 2 && z <= 7)
      for (const c of countriesByPop) {
        const need = c.pop > 5e7 ? 2 : c.pop > 1e7 ? 3 : c.pop > 2e6 ? 4 : 5;
        if (z >= need) add(c.ly, c.lx, c.n, 'ob-country', false);
      }
    let n = 0;
    for (const p of placesSorted) {
      if (p[3] > z + 0.2) break;
      if (n > 140) break;
      if (p[4] === 1) continue;                            // capitals already placed
      const before = out.length;
      add(p[1], p[0], p[2], 'ob-city', true);
      if (out.length > before) n++;
    }
    if (z >= 5 && z <= 10)
      for (const a of adminLabels) if (a.z <= z + 0.6) add(a.ly, a.lx, a.n, 'ob-admin', false);
    out.forEach(m => labels.addLayer(m));
  }

  function refresh() {
    if (!map || !OB.enabled) return;
    const z = map.getZoom();
    if (z >= 4 && !adminOn) { admin1.addTo(map); adminOn = true; }
    else if (z < 4 && adminOn) { map.removeLayer(admin1); adminOn = false; }
    drawGrid(z);
    drawLabels(z);
  }
})();
