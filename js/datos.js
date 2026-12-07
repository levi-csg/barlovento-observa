/* Carga de datos desde los CSV de la carpeta datos/.
   Devuelve la misma estructura que usaba el prototipo del diseño:
   D (catálogo de estaciones), DAYS (registros por estación y día), FIRST, LAST y LOAD. */
(function () {
  const ZONAS = ["Norte", "Centro", "Sur"];
  const MES_INICIAL = "2026-11";
  const CARPETA = "datos/";

  // Parser CSV: coma como separador, comillas dobles opcionales, ignora BOM.
  function parseCSV(texto) {
    texto = texto.replace(/^﻿/, "");
    const filas = [];
    let fila = [], campo = "", comillas = false;
    for (let i = 0; i < texto.length; i++) {
      const c = texto[i];
      if (comillas) {
        if (c === '"') { if (texto[i + 1] === '"') { campo += '"'; i++; } else comillas = false; }
        else campo += c;
      } else if (c === '"') comillas = true;
      else if (c === ",") { fila.push(campo); campo = ""; }
      else if (c === "\n" || c === "\r") {
        if (c === "\r" && texto[i + 1] === "\n") i++;
        fila.push(campo); filas.push(fila); fila = []; campo = "";
      } else campo += c;
    }
    if (campo !== "" || fila.length) { fila.push(campo); filas.push(fila); }
    const limpias = filas.map(f => f.map(x => x.trim())).filter(f => f.some(x => x !== ""));
    if (!limpias.length) return [];
    const cab = limpias[0].map(h => h.toLowerCase());
    return limpias.slice(1).map(f => Object.fromEntries(cab.map((h, i) => [h, f[i] ?? ""])));
  }

  // Descarga un archivo; si no existe (404) o falla, devuelve null sin mostrar error.
  async function bajar(nombre) {
    try {
      const res = await fetch(CARPETA + nombre, { cache: "no-cache" });
      if (!res.ok) return null;
      const lm = res.headers.get("Last-Modified");
      return { texto: await res.text(), modificado: lm ? new Date(lm) : null };
    } catch (e) {
      return null;
    }
  }

  // Quita caracteres que podrían romper el HTML.
  const limpio = s => (s || "").replace(/[<>"`]/g, "").replace(/\s+/g, " ").trim();
  // "CUSCO" -> "Cusco" (solo textos escritos enteramente en mayúsculas).
  const capital = s => (s.length > 3 && s === s.toUpperCase() && s !== s.toLowerCase())
    ? s.toLowerCase().replace(/(^|[\s-])(\S)/g, (m, a, b) => a + b.toUpperCase()) : s;
  const numero = s => { if (s === "" || s == null) return null; const n = Number(s); return isFinite(n) ? n : null; };
  const pad = n => String(n).padStart(2, "0");

  function mesesHastaHoy() {
    const hoy = new Date(), fin = `${hoy.getFullYear()}-${pad(hoy.getMonth() + 1)}`;
    const out = []; let [y, m] = MES_INICIAL.split("-").map(Number);
    while (`${y}-${pad(m)}` <= fin) { out.push(`${y}-${pad(m)}`); m++; if (m > 12) { m = 1; y++; } }
    return out;
  }

  window.cargarDatos = async function () {
    const meses = mesesHastaHoy();
    const [archEst, archPP] = await Promise.all([
      Promise.all(ZONAS.map(z => bajar(`estaciones_${z}.csv`))),
      // Orden: por mes ascendente, para que el mes más reciente sobrescriba al anterior.
      Promise.all(meses.flatMap(m => ZONAS.map(z => bajar(`pp_diaria_${z}_${m}.csv`))))
    ]);

    let LOAD = null;
    const nota = a => { if (a && a.modificado && !isNaN(a.modificado) && (!LOAD || a.modificado > LOAD)) LOAD = a.modificado; };

    // Catálogo de estaciones (sin las Retiradas)
    const D = [], vistos = new Set();
    archEst.forEach(a => {
      if (!a) return; nota(a);
      parseCSV(a.texto).forEach(r => {
        const code = limpio(r.codigo);
        const estado = capital(limpio(r.estado));
        if (!code || vistos.has(code) || estado.toLowerCase() === "retirado") return;
        vistos.add(code);
        const lat = numero(r.latitud), lon = numero(r.longitud);
        D.push({
          code,
          dist: capital(limpio(r.distrito)),
          prov: capital(limpio(r.provincia)),
          dep: capital(limpio(r.departamento)) || "Sin departamento",
          sector: limpio(r.sector) || "Sin sector asignado",
          lat, lon,
          alt: numero(r.altitud),
          // Texto original del CSV, para mostrarlo tal cual en la ficha
          altTxt: numero(r.altitud) != null ? limpio(r.altitud) : "",
          estado: estado || "Sin estado",
          geo: lat != null && lon != null
        });
      });
    });

    // Precipitación diaria. Un día sin fila = sin dato.
    const DAYS = {};
    D.forEach(s => DAYS[s.code] = {});
    let FIRST = null, LAST = null;
    archPP.forEach(a => {
      if (!a) return; nota(a);
      parseCSV(a.texto).forEach(r => {
        const fecha = r.fecha, code = r.codigo, est = (r.estado_dato || "").toLowerCase(), v = numero(r.pp_mm);
        if (!fecha || !code || !est || r.pp_mm === "" || v == null) return;   // filas con campos vacíos
        if (!/^\d{4}-\d{2}-\d{2}$/.test(fecha) || !DAYS[code]) return;
        let rec;
        if (est === "traza") rec = { s: "T" };
        else if (est === "rebalso") rec = { s: "ovf", v };
        else if (est === "ok") rec = { s: "n", v };
        else if (est === "acum24") rec = { s: "n", v, a: 1 };
        else return;
        DAYS[code][fecha] = rec;
        if (!FIRST || fecha < FIRST) FIRST = fecha;
        if (!LAST || fecha > LAST) LAST = fecha;
      });
    });

    if (!LAST) { // sin ningún dato: se usa el día anterior a hoy
      const d = new Date(); d.setDate(d.getDate() - 1);
      LAST = FIRST = `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
    }
    return { D, DAYS, FIRST, LAST, LOAD };
  };
})();
