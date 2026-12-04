/* =====================================================================
   Evaluación única por muestra · Panel CVA
   ---------------------------------------------------------------------
   - Cada muestra se califica UNA vez: 8 criterios del 1 al 9, mostrados
     como termómetros (de Bajo a Alto).
   - Las tazas de la mesa solo se marcan: Uniforme, No uniforme (−2) o
     Defectuosa (−4).
   - Descriptores con ícono: fragancia → enzimáticos, aroma →
     caramelizados, sabor → destilación seca (hasta 5 cada uno), post
     gusto → sabores básicos (hasta 2), tipo de acidez (uno) y cuerpo
     (hasta 2).
   - Internamente se generan las tazas con las mismas notas, así el
     cálculo original del puntaje no cambia.
   ===================================================================== */
(function cvaEvaluacion(ADMIN) {
  // Opciones que se despliegan al elegir estos descriptores (iguales en todos los grupos)
  var OP_FLORAL = [["Jazmín", "🤍"], ["Lavanda", "🪻"], ["Té negro", "🫖"], ["Manzanilla", "🌼"]];
  var OP_FRUTAL = [["Pasas", "🍇"], ["Durazno", "🍑"], ["Uva", "🍇"], ["Tamarindo", "🟤"], ["Mango", "🥭"], ["Cereza", "🍒"],
                   ["Arándano", "🫐"], ["Fresa", "🍓"], ["Frambuesa", "🍓"], ["Zarzamora", "🫐"], ["Higo", "🟣"], ["Mandarina", "🍊"]];
  var OP_VERDE = [["Té verde", "🍵"], ["Menta", "🌱"], ["Romero", "🌿"]];
  var OP_CEREAL = [["Trigo", "🌾"], ["Malta", "🍺"], ["Maíz", "🌽"]];
  var AROMAS = [
    { g: "Enzimáticos", niveles: [
      ["Muy complejo", [["Floral", "🌸", OP_FLORAL], ["Miel", "🍯"], ["Flor de café", "🌼"], ["Té de rosas", "🌹"]]],
      ["Complejo", [["Frutal", "🍓", OP_FRUTAL], ["Manzana", "🍎"], ["Limón", "🍋"], ["Albaricoque", "🍑"]]],
      ["Básico", [["Verde/vegetal", "🥬", OP_VERDE], ["Papa", "🥔"], ["Guisante", "🫛"], ["Pepino", "🥒"]]]] },
    { g: "Caramelizados", niveles: [
      ["Muy complejo", [["Mantequilla", "🧈"], ["Vainilla", "🍦"], ["Caramelo", "🍬"]]],
      ["Complejo", [["Almendras", "🌰"], ["Nueces", "🌰"], ["Avellanas", "🌰"]]],
      ["Básico", [["Pan tostado", "🍞"], ["Chocolate bitter", "🍫"], ["Maní tostado", "🥜"]]]] },
    { g: "Destilación seca", niveles: [
      ["Muy complejo", [["Semilla de cilantro", "🌿"], ["Jarabe de maple", "🍁"], ["Clavo de olor", "🫙"]]],
      ["Complejo", [["Cereal", "🌾", OP_CEREAL], ["Pimienta", "🧂"], ["Grosella negra", "🫐"]]],
      ["Básico", [["Cedro", "🌲"], ["Café tostado", "☕"], ["Tabaco", "🍂"], ["Maderado", "✏️", null, "lápiz tajado"]]]] }
  ];
  // Dulce despliega las mismas opciones que en la rueda de sabores
  var OP_DULCE = [
    ["Azúcar morena", [["Melaza", "🫙"], ["Jarabe de maple", "🍁"], ["Caramelo", "🍮"], ["Miel", "🍯"], ["Panela", "🟫"], ["Azúcar morena", "🍮"]]],
    ["Otros dulces", [["Vainilla", "🍦"], ["Vainillina", "🍨"], ["Dulce general", "🍭"], ["Aromas dulces", "🍬"], ["Toffee", "🍬"], ["Mantequilla", "🧈"]]]];
  var BASICOS = [["Salado", "🧂"], ["Amargo", "☕"], ["Ácido", "🍋"], ["Umami", "🍄"], ["Dulce", "🍭", OP_DULCE]];
  /* Acidez y cuerpo: una sola lista cada uno (lo de la hoja 1–15 ya va dentro, sin conceptos repetidos).
     Formato: [nombre, ícono, opciones que se despliegan, nota] */
  var ACIDEZ = { pos: [
      ["Neutra", "⚪"], ["Leve", "🍃"], ["Suave", "☁️"],
      ["Acidez dulce", "🍊", [["Jugosa", "🍊"], ["Frutal", "🍓"], ["Brillante", "✨"], ["Melosa", "🍯"], ["Vinosa", "🍷"]]],
      ["Acidez seca", "🌾", [["Herbácea", "🌿"], ["A pasto", "🌱"], ["Punzante", "📌"]]]],
    neg: [["Acre", "⚠️"], ["Agrio", "😖"]] };
  var CUERPO = { pos: [
      ["Acuoso", "💧"], ["Liviano", "🪶"],
      ["Suave", "🎀", [["Sedoso", "🎀"], ["Terso", "🫧"], ["Aterciopelado", "🧣"], ["Almibarado", "🍯"]]],
      ["Cremoso", "🥛"], ["Oleoso", "🫒", null, "aceitoso"], ["Untuoso", "🧈"]],
    neg: [["Astringente", "🍵", null, "secante"], ["Áspero", "🪨", [["Arenoso", "🏖️"], ["Calcáreo", "🧱"]]], ["Grumoso", "🥣"], ["Metálico", "🔩"]] };
  // Nombres que antes estaban repetidos con otra palabra: se pasan al nombre único
  var RENOMBRE = { "Áspera": "Áspero", "Aceitosa": "Oleoso", "Secante": "Astringente", "Metálica": "Metálico" };
  // Grupo de descriptores que va después de cada criterio (índice en CRITERIA)
  var GRUPOS = {
    0: { k: "fr", titulo: "Fragancia · Enzimáticos", max: 5, tipo: "familia", fam: 0 },
    1: { k: "ar", titulo: "Aroma · Caramelizados", max: 5, tipo: "familia", fam: 1 },
    2: { k: "sa", titulo: "Sabor · Destilación seca", max: 5, tipo: "familia", fam: 2 },
    3: { k: "pg", titulo: "Post gusto · Sabores básicos", max: 2, tipo: "cva", lista: BASICOS, soloBase: true }, // el máximo cuenta solo los sabores básicos
    4: { k: "ac", titulo: "Tipo de acidez", max: 2, tipo: "posneg", lista: ACIDEZ },
    6: { k: "bo", titulo: "Cuerpo y sensación en boca", max: 3, tipo: "posneg", lista: CUERPO }
  };
  /* Descriptores del formato 1–15 (rueda de sabores SCA). Los mismos para fragancia, aroma y sabor.
     Cada atributo puede tener secciones: [nombre de la sección, [opciones]] */
  var CVA_ATRIB = [
    ["Floral", "🌸", OP_FLORAL],
    ["Frutal", "🍓", OP_FRUTAL],
    ["Ácido/fermentado", "🧪", [
      ["Ácido", [["Ácido agrio", "🍋"], ["Ácido acético", "🫙"], ["Ácido cítrico", "🍊"], ["Ácido málico", "🍏"], ["Ácido butírico", "🧀"], ["Ácido isovalérico", "🧦"]]],
      ["Alcohol/fermentado", [["Vinoso", "🍷"], ["Whisky", "🥃"], ["Ron", "🥃"], ["Fermentado", "🫧"], ["Sobremaduro", "🍌"]]]]],
    ["Verde/vegetal", "🌿", OP_VERDE],
    ["Tostado", "🔥", [
      ["Tabaco", [["Tabaco de pipa", "🪈"], ["Tabaco", "🍂"]]],
      ["Quemado", [["Acre", "💨"], ["Ceniza", "🩶"], ["Ahumado", "🌫️"], ["Tostado oscuro", "☕"]]],
      ["Cereal", [["Grano", "🌾"], ["Malta", "🍺"], ["Pan tostado", "🍞"]]]]],
    ["Nueces/cacao", "🌰", [
      ["Nueces", [["Maní", "🥜"], ["Avellana", "🌰"], ["Almendra", "🌰"], ["Nuez", "🌰"], ["Pecana", "🌰"]]],
      ["Cacao", [["Chocolate", "🍫"], ["Chocolate oscuro", "🍫"], ["Chocolate con leche", "🍫"], ["Cacao en polvo", "🟫"]]]]],
    ["Especiado", "🌶️", [
      ["Especiado", [["Picante", "🌶️"], ["Pimienta", "🧂"], ["Anís", "⭐"], ["Nuez moscada", "🌰"], ["Canela", "🪵"], ["Clavo de olor", "🫙"], ["Jengibre", "🫚"], ["Cardamomo", "🌿"]]]]],
    ["Dulce", "🍬", OP_DULCE],
    ["Otros", "🗂️", [
      ["Papel/humedad", [["Rancio", "🥫"], ["Cartón", "📦"], ["Papel", "📄"], ["Madera", "🪵"], ["Moho/humedad", "🍄"], ["Polvo húmedo", "🌧️"], ["Terroso", "🟤"], ["Animal", "🐾"], ["Carnoso", "🥩"], ["Fenólico", "⚗️"]], 1],
      ["Químico", [["Amargo", "☕"], ["Salado", "🧂"], ["Medicinal", "💊"], ["Petróleo", "🛢️"], ["Zorrillo", "🦨"], ["Caucho", "🛞"]], 1]]]
  ];
  var CVA_ACIDEZ = [["Acidez seca", "🌾", [], "herbácea, a pasto, punzante"], ["Acidez dulce", "🍊", [], "jugosa, frutal, brillante"]];
  var CVA_BOCA = [["Áspera", "🪨", [], "arenosa, calcárea"], ["Aceitosa", "🫒"], ["Suave", "🎀", [], "aterciopelada, sedosa, almibarada"], ["Secante", "🍵"], ["Metálica", "🔩"]];
  // Grupos extra que van debajo de los existentes cuando la tarea usa la escala 1–15
  var EXTRA15 = {
  };
  // Opciones de un atributo como lista plana (con secciones o sin ellas)
  function opcionesDe(d) {
    var h = d[2] || [], out = [];
    h.forEach(function (x) { if (Array.isArray(x[1])) x[1].forEach(function (o) { out.push(o); }); else out.push(x); });
    return out;
  }
  // Secciones para pintar: [[título, opciones, negativa]]; sin secciones, una sola sin título
  function seccionesDe(d) {
    var h = d[2] || [];
    if (!h.length) return [];
    if (Array.isArray(h[0][1])) return h;
    return [[null, h]];
  }
  var HIJOS = {}; // atributo -> sus opciones
  CVA_ATRIB.forEach(function (d) {
    var n = opcionesDe(d).map(function (h) { return h[0]; });
    seccionesDe(d).forEach(function (sc) { if (sc[0]) n.push(sc[0]); }); // nombres antiguos guardados
    if (n.length) HIJOS[d[0]] = n;
  });
  function grupoPorK(k) {
    if (escala() === 15) {
      var h = []; Object.keys(HOJA).forEach(function (i) { h = h.concat(HOJA[i]); });
      var g = h.filter(function (x) { return x.k === k; })[0]; if (g) return g;
    }
    var todos = Object.keys(GRUPOS).map(function (i) { return GRUPOS[i]; }).concat(Object.keys(EXTRA15).map(function (i) { return EXTRA15[i]; }));
    return todos.filter(function (g) { return g.k === k; })[0];
  }
  var ICONO = {}, FAMILIA = {};
  AROMAS.forEach(function (g, f) { g.niveles.forEach(function (n) { n[1].forEach(function (d) {
    ICONO[d[0]] = d[1]; FAMILIA[d[0]] = f;
    opcionesDe(d).forEach(function (h) { if (!ICONO[h[0]]) ICONO[h[0]] = h[1]; FAMILIA[h[0]] = f; });
    if (d[2] && !HIJOS[d[0]]) HIJOS[d[0]] = opcionesDe(d).map(function (h) { return h[0]; });
  }); }); });
  [ACIDEZ, CUERPO].forEach(function (L) { L.pos.concat(L.neg).forEach(function (d) {
    ICONO[d[0]] = d[1];
    var o = opcionesDe(d); o.forEach(function (h) { ICONO[h[0]] = h[1]; });
    if (o.length) HIJOS[d[0]] = o.map(function (h) { return h[0]; });
  }); });
  BASICOS.forEach(function (d) { ICONO[d[0]] = d[1]; });
  CVA_ATRIB.concat(CVA_ACIDEZ, CVA_BOCA).forEach(function (d) { if (!ICONO[d[0]]) ICONO[d[0]] = d[1]; opcionesDe(d).forEach(function (h) { if (!ICONO[h[0]]) ICONO[h[0]] = h[1]; }); });
  window.CVA_ICONO = ICONO;

  /* Formato 1–15: fragancia, aroma y sabor en un solo grupo cada uno.
     Primero su familia (enzimáticos, caramelizados o destilación seca) y luego
     los demás descriptores de la rueda, sin repetir ninguno. */
  var MISMO = { "Nuez": "Nueces", "Avellana": "Avellanas", "Almendra": "Almendras", "Maní": "Maní tostado", "Chocolate oscuro": "Chocolate bitter" };
  function clave(n) { n = MISMO[n] || n; return n.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, ""); }
  var FUSION = {}, HIJOS_K = {};
  [["fr", "Fragancia"], ["ar", "Aroma"], ["sa", "Sabor"]].forEach(function (x, f) {
    var vistos = {}, hijos = {};
    function marca(n) { vistos[clave(n)] = 1; }
    function visto(n) { return !!vistos[clave(n)]; }
    AROMAS[f].niveles.forEach(function (n) { n[1].forEach(function (d) { marca(d[0]); opcionesDe(d).forEach(function (h) { marca(h[0]); }); if (d[2]) hijos[d[0]] = opcionesDe(d).map(function (h) { return h[0]; }); }); });
    var otros = [];
    CVA_ATRIB.forEach(function (d) {
      if (visto(d[0])) return;
      var secs = seccionesDe(d).map(function (sc) { return [sc[0], sc[1].filter(function (h) { return !visto(h[0]); }), sc[2]]; }).filter(function (sc) { return sc[1].length; });
      secs.forEach(function (sc) { sc[1].forEach(function (h) { marca(h[0]); }); });
      marca(d[0]);
      var nuevo = [d[0], d[1], secs];
      hijos[d[0]] = opcionesDe(nuevo).map(function (h) { return h[0]; });
      otros.push(nuevo);
    });
    FUSION[f] = { k: x[0], titulo: x[1] + " · Descriptores", max: 5, tipo: "fusion", niveles: AROMAS[f].niveles.concat([["Más descriptores", otros]]) };
    HIJOS_K[x[0]] = hijos;
  });

  /* Formato 1–15 (hoja SCA "Formato Descriptivo"): solo los descriptores que la hoja permite marcar, en su orden.
     Fragancia, aroma, sabor y post gusto usan la misma lista; post gusto suma los gustos predominantes (2). */
  var HOJA_ATRIB = [
    ["Floral", "🌸"],
    ["Afrutado", "🍓", [["Bayas", "🫐"], ["Frutas deshidratadas", "🍇"], ["Cítricos", "🍊"]]],
    ["Ácido/Fermentado", "🧪", [["Ácido", "🍋"], ["Fermentado", "🍷"]]],
    ["Verde/Vegetal", "🌿"],
    ["Otra", "🗂️", [["Químico", "⚗️"], ["Humedad/Tierra", "🍄"], ["Madera", "🪵"]]],
    ["Tostado", "🔥", [["Cereal", "🌾"], ["Quemado", "💨"], ["Tabaco", "🍂"]]],
    ["Nueces/Cacao", "🌰", [["Nueces", "🥜"], ["Cacao", "🍫"]]],
    ["Especias", "🌶️"],
    ["Dulce", "🍬", [["Vainilla", "🍦"], ["Azúcar morena", "🍮"]]]
  ];
  var HOJA_GUSTOS = [["Salado", "🧂"], ["Amargo", "☕"], ["Ácido", "🍋"], ["Umami", "🍄"], ["Dulce", "🍭"]];
  var HOJA_BOCA = [["Áspero", "🪨", null, "arenoso, rugoso, raspaso"], ["Aceitoso", "🫒", null, "untuoso, cremoso"],
                   ["Suave", "🎀", null, "aterciopelado, sedoso, almibarado"], ["Metálico", "🔩"], ["Deja seca la boca", "🍵", null, "astringente"]];
  var HOJA = { // índice del criterio -> grupos que van debajo de él
    0: [{ k: "fr", titulo: "Fragancia · Descriptores", max: 5, tipo: "cva", lista: HOJA_ATRIB, hoja: true }],
    1: [{ k: "ar", titulo: "Aroma · Descriptores", max: 5, tipo: "cva", lista: HOJA_ATRIB, hoja: true }],
    2: [{ k: "sa", titulo: "Sabor · Descriptores", max: 5, tipo: "cva", lista: HOJA_ATRIB, hoja: true }],
    3: [{ k: "gp", titulo: "Gustos predominantes", max: 2, tipo: "cva", lista: HOJA_GUSTOS }],
    6: [{ k: "bo", titulo: "Sensación en boca · Descriptores", max: 5, tipo: "cva", lista: HOJA_BOCA }]
  };
  var HIJOS_HOJA = {};
  HOJA_ATRIB.forEach(function (d) { if (d[2]) HIJOS_HOJA[d[0]] = d[2].map(function (h) { return h[0]; }); });
  HOJA_ATRIB.concat(HOJA_GUSTOS, HOJA_BOCA).forEach(function (d) { (d[2] || []).forEach(function (h) { if (!ICONO[h[0]]) ICONO[h[0]] = h[1]; }); if (!ICONO[d[0]]) ICONO[d[0]] = d[1]; });
  // Opción -> su principal (en la hoja, cada línea: principal y, si tiene, sus opciones)
  var PADRE_HOJA = {};
  Object.keys(HIJOS_HOJA).forEach(function (p) { HIJOS_HOJA[p].forEach(function (h) { PADRE_HOJA[h] = p; }); });
  // Principales con opciones que aún no tienen su opción elegida: [["Afrutado", "Fragancia"], …]
  function faltanOpciones(e) {
    var out = [];
    if (escala() !== 15) return out;
    Object.keys(HOJA).forEach(function (i) {
      HOJA[i].forEach(function (G) {
        if (!G.hoja) return;
        var L = e.d[G.k] || [];
        L.forEach(function (x) {
          var hs = HIJOS_HOJA[x];
          if (hs && !hs.some(function (h) { return L.indexOf(h) >= 0; })) out.push([x, CRITERIA[+i].es]);
        });
      });
    });
    return out;
  }
  var MAX_PALABRAS = 10; // notas por criterio
  function palabras(t) { return String(t || "").trim().split(/\s+/).filter(Boolean); }

  function e2(s) { return String(s).replace(/[&<>"]/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]; }); }

  /* ---------- Datos de la evaluación (se guardan dentro de la muestra) ---------- */
  function ev(s) {
    if (!s.ev) {
      var c0 = s.cups[0];
      s.ev = { r: c0 ? c0.r.slice() : Array(8).fill(null), tz: s.cups.map(function (c) { return c.def ? 2 : c.nu ? 1 : 0; }), d: {} };
    }
    if (s.ev.d.fa) { // formato anterior: se reparte cada descriptor en su familia
      var viejos = s.ev.d.fa.concat(s.ev.d.sa || []);
      s.ev.d = { fr: [], ar: [], sa: [], ac: s.ev.d.ac || [], bo: s.ev.d.bo || [] };
      viejos.forEach(function (d) { var k = ["fr", "ar", "sa"][FAMILIA[d]]; if (k && s.ev.d[k].indexOf(d) < 0 && s.ev.d[k].length < 5) s.ev.d[k].push(d); });
    }
    [["fx", "fr", 5], ["fc", "ar", 5], ["sc", "sa", 5], ["ax", "ac", 2], ["mc", "bo", 3]].forEach(function (p) { // antes iban en grupos aparte; ahora en uno solo
      var de = s.ev.d[p[0]];
      if (!Array.isArray(de) || !de.length) return;
      var a = Array.isArray(s.ev.d[p[1]]) ? s.ev.d[p[1]] : (s.ev.d[p[1]] = []);
      de.forEach(function (d) { d = RENOMBRE[d] || d; if (a.indexOf(d) < 0 && a.length < p[2]) a.push(d); });
      s.ev.d[p[0]] = [];
    });
    var idx = samples.indexOf(s);
    var n = window.cvaTazas && idx >= 0 ? window.cvaTazas(idx) : MAX_CUPS; // tazas de esta muestra
    while (s.ev.tz.length < n) s.ev.tz.push(0);
    s.ev.tz.length = n;
    if (!Array.isArray(s.ev.nc)) s.ev.nc = ["", "", "", "", "", "", "", ""];
    ["tu", "fr", "ar", "sa", "pg", "ac", "bo", "fx", "fc", "sc", "ax", "mc", "gp"].forEach(function (k) { if (!Array.isArray(s.ev.d[k])) s.ev.d[k] = []; });
    if (escala() === 15) s.ev.d.pg = []; // 1–15: Post gusto solo lleva gustos predominantes
    return s.ev;
  }
  function completa(e) { var max = escala(); return e.r.every(function (v) { return v >= 1 && v <= max; }); }
  function sincronizar(s) {
    var e = ev(s);
    var max = escala(), r9 = e.r.map(function (v) { return a9(v, max); }); // el cálculo usa la escala 1–9
    s.cups = completa(e) ? e.tz.map(function (t) { return { r: r9.slice(), nu: t === 1, def: t === 2 }; }) : [];
    s.example = false;
  }

  /* ---------- Quién califica (nombre una sola vez, sin usuario) ---------- */
  function lsGet(k) { try { return JSON.parse(localStorage.getItem(k) || "null"); } catch (e) { return null; } }
  function lsSet(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) {} }
  var yo = lsGet("cva-catador") || {};
  if (!/^[a-f0-9]{16,32}$/.test(yo.id || "")) {
    var b = new Uint8Array(8); (window.crypto || window.msCrypto).getRandomValues(b);
    yo.id = Array.prototype.map.call(b, function (x) { return ("0" + x.toString(16)).slice(-2); }).join("");
    lsSet("cva-catador", yo);
  }
  var editarNombre = false;
  // Con sesión de admin en este navegador se puede volver a catar una muestra ya confirmada; los catadores no.
  var ES_ADMIN = !!(window.CVA_VISTA_CATADOR || window.CVA_ADMIN);

  /* ---------- Guardado en el servidor (automático) ---------- */
  var pendientes = lsGet("cva-pendientes") || {}; // por tarea|mesa, por si se corta la señal
  var estado = { tipo: "", txt: "" }, temporizador = null, enviando = false;
  function programarEnvio(s) {
    if (!config.clave) return;
    if (!ev(s).ok) { ponerEstado("", "Borrador en este celular. Al terminar, confirma para guardarla."); return; } // solo se guarda lo confirmado
    var partes = config.clave.split("|"), im = samples.indexOf(s);
    var k = config.clave + "#" + im;
    pendientes[k] = { tarea: partes[0], mesa: partes.slice(1).join("|"), muestra: im, ev: JSON.parse(JSON.stringify(ev(s))) };
    lsSet("cva-pendientes", pendientes);
    clearTimeout(temporizador); temporizador = setTimeout(enviarPendientes, 700);
    ponerEstado("va", "Guardando…");
  }
  // Marca la muestra como guardada en el servidor (en la mesa abierta o en las mesas guardadas de este equipo).
  function marcarGuardada(k, actualizado) {
    var i = k.lastIndexOf("#"), clave = k.slice(0, i), im = +k.slice(i + 1);
    if (config.clave === clave && samples[im] && samples[im].ev && samples[im].ev.ok) { samples[im].ev.srv = actualizado || true; persist(); }
    var g = lsGet("cva-mesas-guardadas");
    if (g && g[clave] && Array.isArray(g[clave].samples) && g[clave].samples[im] && g[clave].samples[im].ev && g[clave].samples[im].ev.ok) {
      g[clave].samples[im].ev.srv = actualizado || true; lsSet("cva-mesas-guardadas", g);
    }
  }
  // Evaluaciones confirmadas en este equipo que el servidor aún no tiene: se vuelven a enviar.
  function reencolar() {
    var g = lsGet("cva-mesas-guardadas") || {}, mesas = {};
    Object.keys(g).forEach(function (c) { if (g[c] && Array.isArray(g[c].samples)) mesas[c] = g[c].samples; });
    if (config.clave) mesas[config.clave] = samples; // la mesa abierta manda
    Object.keys(mesas).forEach(function (c) {
      var partes = c.split("|"); if (partes.length < 2 || !partes[0]) return;
      mesas[c].forEach(function (s, im) {
        var e = s && s.ev, k = c + "#" + im;
        if (!e || !e.ok || e.srv || pendientes[k]) return;
        pendientes[k] = { tarea: partes[0], mesa: partes.slice(1).join("|"), muestra: im, ev: JSON.parse(JSON.stringify(e)) };
      });
    });
    lsSet("cva-pendientes", pendientes);
  }
  function enviarPendientes() {
    if (enviando) return;
    Object.keys(pendientes).forEach(function (k) { if (!pendientes[k].ev || !pendientes[k].ev.ok) delete pendientes[k]; }); // borradores antiguos: no se envían
    lsSet("cva-pendientes", pendientes);
    var claves = Object.keys(pendientes); if (!claves.length) return;
    if (!yo.nombre) { ponerEstado("aviso", "Escribe el nombre del evaluador arriba para guardar la evaluación."); return; }
    enviando = true;
    var errores = [];
    (function siguiente(i) {
      if (i >= claves.length) {
        enviando = false;
        if (errores.length) ponerEstado("error", "No se guardó en el servidor: " + errores[0] + ". Se volverá a intentar sola."); // solo de la muestra abierta
        return;
      }
      var k = claves[i], p = pendientes[k];
      if (!p) { siguiente(i + 1); return; }
      fetch("registrar.php", {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ tarea: p.tarea, mesa: p.mesa, muestra: p.muestra || 0, catador: yo.id, nombre: yo.nombre, ev: p.ev })
      }).then(function (r) { return r.json().catch(function () { return { ok: false, error: "respuesta inválida del servidor (" + r.status + ")" }; }); })
        .then(function (res) {
          if (res.ok) {
            // Solo se borra de pendientes cuando el servidor la tiene.
            if (pendientes[k] === p) delete pendientes[k];
            lsSet("cva-pendientes", pendientes);
            marcarGuardada(k, res.actualizado);
            var h = new Date(res.actualizado).toLocaleTimeString("es-PE", { hour: "2-digit", minute: "2-digit", timeZone: "America/Lima" });
            if (k === config.clave + "#" + current) ponerEstado("ok", "Confirmada y guardada en el servidor · " + h);
          } else {
            p.error = res.error || "error desconocido"; lsSet("cva-pendientes", pendientes);
            if (k === config.clave + "#" + current) errores.push(p.error);
          }
          siguiente(i + 1);
        })
        .catch(function () { enviando = false; ponerEstado("aviso", "Sin conexión. Se guardará cuando vuelva la señal."); });
    })(0);
  }
  window.addEventListener("online", enviarPendientes);
  reencolar(); setTimeout(enviarPendientes, 1000);
  setInterval(function () { if (Object.keys(pendientes).length) enviarPendientes(); }, 30000);
  function ponerEstado(tipo, txt) {
    estado = { tipo: tipo, txt: txt };
    var el = document.getElementById("ev-sync"); if (el) { el.className = "ev-sync " + tipo; el.textContent = txt; }
  }

  /* ---------- Tarjeta de evaluación ---------- */
  var tarjeta = document.createElement("section");
  tarjeta.className = "card ev-card";
  tarjeta.id = "ev-card";
  var detalle = document.getElementById("view-detail");
  (detalle.querySelector(".mesas-fila") || detalle.querySelector(".detail-bar")).after(tarjeta);
  // La calificación por taza original y el registro de tazas ya no se usan.
  var original = document.querySelector("#d-grid > section.card");
  if (original) { original.hidden = true; original.style.display = "none"; }
  // En la muestra solo queda la tarjeta del puntaje.
  ["log", "tbody", "targets", "insights"].forEach(function (id) {
    var el = document.getElementById(id); if (!el) return;
    var c = el.closest("section"); if (c) { c.hidden = true; c.style.display = "none"; }
  });
  var vacio = document.getElementById("d-empty"); vacio.classList.add("ev-oculto");

  function escala() { return window.cvaEscala ? window.cvaEscala() : 9; }
  function a9(v, max) { return max === 9 ? v : 1 + (v - 1) * 8 / (max - 1); } // nota equivalente en 1–9
  // Descriptive Form (1–15): la barra va de amarillo (bajo) a ámbar y rojo (alto), sin cortes por rangos
  function tono(n) { return Math.round(52 - (n - 1) / 14 * 52); } // matiz HSL: 52 amarillo → 0 rojo
  function color(n, luz) { return "hsl(" + tono(n) + ", 92%, " + (luz || 50) + "%)"; }
  // Ambos formatos (1–9 y 1–15): notas en cuartos de punto (1, 1.25, 1.50, 1.75, 2…).
  function paso() { return 0.25; }
  function cuarto(v) { var p = paso(); return Math.round(v / p) * p; }
  function fmtNota(v) { return v % 1 ? v.toFixed(2) : String(v); }
  window.cvaFmtNota = fmtNota;
  function termometro(i, v) {
    var max = escala(), pct = v ? (v - 0.5) / max * 100 : 0, c15 = max === 15; // la marca cae sobre el número elegido
    var base = v ? Math.floor(v) : 0;
    var nums = []; for (var n = 1; n <= max; n++) nums.push(n);
    return '<div class="termo' + (c15 ? " t15" : "") + '" role="slider" tabindex="0" data-i="' + i + '" aria-label="' + e2(CRITERIA[i].es) + '" aria-valuemin="1" aria-valuemax="' + max + '" aria-valuenow="' + (v || "") + '"' + (v ? "" : ' aria-valuetext="Sin calificar"') + '>' +
      '<span class="termo-bulbo' + (v ? " on" : "") + '"' + (c15 && v ? ' style="background:' + color(v) + '"' : "") + '></span>' +
      '<span class="termo-tubo"><span class="termo-tapa" style="left:' + pct + '%"></span>' +
      (v ? '<span class="termo-marca" style="left:' + pct + '%' + (c15 ? ";border-color:" + color(v, 42) : "") + '"></span>' : "") + '</span></div>' +
      '<div class="termo-nums n' + max + '">' + nums.map(function (n) {
        var sel = n === base;
        // Con decimales, el número siguiente se pinta en la proporción elegida (5.25 → el 6 al 25 %).
        var parte = v && v % 1 && n === base + 1 ? Math.round((v % 1) * 100) : 0;
        return '<button type="button" data-i="' + i + '" data-v="' + n + '"' +
          (sel ? ' class="sel" aria-pressed="true"' : parte ? ' class="parcial" style="--parte:' + parte + '%"' : "") + '>' + n + '</button>';
      }).join("") + '</div>' +
      (v ? '<div class="termo-fino"><span>Ajuste fino</span>' + [0, 0.25, 0.5, 0.75].filter(function (q) { return base + q <= max; }).map(function (q) {
        var x = base + q;
        return '<button type="button" data-i="' + i + '" data-v="' + x + '"' + (x === v ? ' class="sel" aria-pressed="true"' : "") + '>' + fmtNota(x) + '</button>';
      }).join("") + '</div>' : "") +
      '<div class="termo-escala"><span>Bajo</span><span>Medio</span><span>Alto</span></div>';
  }
  window.cvaColor15 = color;
  function chip(nombre, icono, sel, neg, k, nota, sub) {
    return '<button type="button" class="desc-chip' + (sel ? " sel" : "") + (neg ? " neg" : "") + (sub ? " hijo" : "") + '" data-k="' + k + '" data-d="' + e2(nombre) + '" aria-pressed="' + (sel ? "true" : "false") + '">' +
      '<span class="desc-ico" aria-hidden="true">' + icono + '</span><span class="desc-nom">' + e2(nombre).replace(/\//g, "/<wbr>") + '</span>' +
      (nota ? '<span class="desc-nota">' + e2(nota) + '</span>' : "") + '</button>';
  }
  /* Nivel de tueste (solo formato 1–15): descriptivo, no suma puntaje */
  var TUESTES = [["Claro", "#b9825e"], ["Medio claro", "#94573a"], ["Medio", "#7a3b20"], ["Medio oscuro", "#5a2812"], ["Oscuro", "#3a1a0c"]];
  function grano(color) {
    return '<svg viewBox="0 0 40 40" width="40" height="40" aria-hidden="true"><circle cx="20" cy="20" r="19" fill="' + color + '"/>' +
      '<g transform="rotate(30 20 20)" fill="none" stroke="#fff" stroke-width="2.4" stroke-linecap="round">' +
      '<ellipse cx="20" cy="20" rx="7.5" ry="11"/><path d="M20 9.5c-4 4.5 4 8.5 0 12.5s-1 6 0 8.5"/></g></svg>';
  }
  function tueste(e) {
    var sel = e.d.tu[0] || "";
    return '<div class="ev-tueste"><div class="ev-cab"><span>Nivel de tueste</span><span class="desc-cuenta">Descriptivo · no suma puntaje</span></div>' +
      '<div class="tueste-fila" role="radiogroup" aria-label="Nivel de tueste">' + TUESTES.map(function (t) {
        var on = sel === t[0];
        return '<button type="button" role="radio" aria-checked="' + on + '" class="tueste' + (on ? " sel" : "") + '" data-tueste="' + e2(t[0]) + '">' +
          grano(t[1]) + '<span>' + e2(t[0]) + '</span></button>';
      }).join("") + '</div></div>';
  }
  // Fila de descriptores; los que tienen opciones las despliegan debajo al elegirlos
  function chipsConOpciones(lista, elegidos, k, neg, unica) {
    return '<div class="desc-chips">' + lista.map(function (d) {
      var hijos = opcionesDe(d), on = elegidos.indexOf(d[0]) >= 0;
      var abierto = hijos.length && (on || hijos.some(function (h) { return elegidos.indexOf(h[0]) >= 0; }));
      var c = chip(d[0], d[1], on, !!neg, k, hijos.length ? (abierto ? "Opciones abajo ▾" : "Toca para ver opciones") : d[3]);
      if (!abierto) return c;
      var secs = seccionesDe(d), varias = secs.length > 1 || (secs[0] && secs[0][0] && secs[0][0] !== d[0]);
      var conOpcion = hijos.some(function (h) { return elegidos.indexOf(h[0]) >= 0; });
      var titulo = unica ? (conOpcion ? e2(d[0]) + ": opción elegida (toca otra para cambiarla)" : e2(d[0]) + ": elige una opción (obligatorio)")
                         : e2(d[0]) + ": elige las que apliquen";
      return c + '<div class="desc-subpanel' + (unica && !conOpcion ? " falta" : "") + '"><p class="desc-nivel">' + titulo + '</p>' +
        secs.map(function (sc) {
          return (varias && sc[0] ? '<p class="desc-sec">' + e2(sc[0]) + '</p>' : '') + '<div class="desc-chips">' +
            sc[1].map(function (h) { return chip(h[0], h[1], elegidos.indexOf(h[0]) >= 0, !!(sc[2] || neg), k, null, true); }).join("") + '</div>';
        }).join("") + '</div>';
    }).join("") + '</div>';
  }
  // Cuántos cuentan para el máximo (en post gusto solo los sabores básicos, no las opciones de Dulce)
  function cuentan(G, lista) {
    if (G.hoja) { var princ = G.lista.map(function (d) { return d[0]; }); return lista.filter(function (x) { return princ.indexOf(x) >= 0; }).length; }
    if (!G.soloBase) return lista.length;
    var base = G.lista.map(function (d) { return d[0]; });
    return lista.filter(function (x) { return base.indexOf(x) >= 0; }).length;
  }
  function grupo(G, e) {
    var elegidos = e.d[G.k], n = cuentan(G, elegidos);
    var cuenta = G.hoja ? "Hasta " + G.max + " principales · " + n + " elegido" + (n === 1 ? "" : "s") : G.max === 1 ? "Elige uno" : G.max === 0 ? "Marca los que apliquen · " + n + " marcado" + (n === 1 ? "" : "s")
      : "Hasta " + G.max + " · " + n + " elegido" + (n === 1 ? "" : "s");
    var html = '<details class="desc-grupo"' + (elegidos.length ? "" : "") + '><summary><span class="desc-tit">' + e2(G.titulo) + '</span>' +
      '<span class="desc-cuenta">' + cuenta + '</span>' +
      '<span class="desc-resumen">' + elegidos.map(function (d) { return '<span>' + (ICONO[d] || "") + " " + e2(d) + '</span>'; }).join("") + '</span></summary><div class="desc-cuerpo">';
    if (G.tipo === "cva") { // como en la hoja: al tocar un atributo con opciones, se despliegan debajo
      html += chipsConOpciones(G.lista, elegidos, G.k, false, !!G.hoja);
    } else if (G.tipo === "familia" || G.tipo === "fusion") {
      (G.niveles || AROMAS[G.fam].niveles).forEach(function (n) {
        html += '<p class="desc-nivel">' + e2(n[0]) + '</p>' +
          chipsConOpciones(n[1], elegidos, G.k);
      });
    } else if (G.tipo === "posneg") {
      html += chipsConOpciones(G.lista.pos, elegidos, G.k);
      html += '<p class="desc-nivel">Negativos</p>' + chipsConOpciones(G.lista.neg, elegidos, G.k, true);
    } else {
      var pos = G.lista.filter(function (d) { return !d[2]; }), neg = G.lista.filter(function (d) { return d[2]; });
      html += '<div class="desc-chips">' + pos.map(function (d) { return chip(d[0], d[1], elegidos.indexOf(d[0]) >= 0, false, G.k); }).join("") + '</div>';
      if (neg.length) html += '<p class="desc-nivel">Negativos</p><div class="desc-chips">' + neg.map(function (d) { return chip(d[0], d[1], elegidos.indexOf(d[0]) >= 0, true, G.k); }).join("") + '</div>';
    }
    return html + '</div></details>';
  }
  var abiertos = {};
  function bloqueada() { return !!ev(S()).ok; }
  var confirmando = false;
  function pintar() {
    var s = S(), e = ev(s), lock = !!e.ok;
    if (lock) confirmando = false;
    tarjeta.classList.toggle("bloqueada", lock);
    var faltan = e.r.filter(function (v) { return !(v >= 1); }).length;
    var quien = (!yo.nombre || editarNombre)
      ? '<div class="ev-nombre"><label for="ev-nom">Nombre del evaluador</label><p class="sub">Así queda registrada la evaluación en los resultados y el reporte.</p>' +
        '<div class="ev-nombre-fila"><input id="ev-nom" type="text" maxlength="60" autocomplete="name" placeholder="Ej. Ana Torres" value="' + e2(yo.nombre || "") + '">' +
        '<button type="button" class="primary" id="ev-nom-ok">Guardar</button></div></div>'
      : '<div class="ev-quien"><span>Evaluador: <b>' + e2(yo.nombre) + '</b></span><span class="ev-quien-btns">' +
        '<button type="button" class="ev-link" id="ev-nom-cambiar">Editar nombre</button>' +
        '<button type="button" class="ev-link" id="ev-otra">Soy otra persona</button></span></div>';
    var html = quien + '<h2>Evaluación de la muestra</h2>' +
      '<p class="sub">Califica una sola vez el café de esta muestra. ' + (escala() === 15
        ? 'Descriptive Form: 1 bajo · 8 medio · 15 alto.'
        : '1 extremadamente bajo · 5 ni alto ni bajo · 9 extremadamente alto.') + '</p>' +
      (lock ? '<p class="ev-confirmada"><span aria-hidden="true">✓</span> Evaluación confirmada' + (e.okAt ? " el " + e2(new Date(e.okAt).toLocaleString("es-PE", { day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit", timeZone: "America/Lima" })) : "") + (ES_ADMIN ? '' : ' · Ya no se puede editar.') + '</p>' +
        (ES_ADMIN ? '<p class="ev-recatar"><button type="button" class="ev-link" id="ev-recatar">Volver a catar (admin)</button> <span class="sub">Al volver a confirmar, reemplaza la evaluación guardada.</span></p>' : "") : "") +
      '<p id="ev-sync" class="ev-sync ' + estado.tipo + '">' + e2(lock && !estado.txt ? (e.srv ? "Confirmada y guardada en el servidor" : "Confirmada en este equipo · pendiente de guardar en el servidor") : estado.txt) + '</p>' +
      (function () {
        var fo = faltanOpciones(e);
        return fo.length ? '<p class="ev-falta">Falta elegir la opción de: ' + fo.map(function (x) { return e2(x[0]) + " (" + e2(x[1].toLowerCase()) + ")"; }).join(", ") + '.</p>' : "";
      })() +
      (lock ? "" : '<p class="ev-falta' + (faltan ? "" : " ok") + '">' + (faltan ? "Faltan " + faltan + " de 8 criterios para calcular el puntaje." : "Evaluación completa. Revísala y confirma al final.") + '</p>') +
      (escala() === 15 ? tueste(e) : "");
    CRITERIA.forEach(function (cr, i) {
      var v = e.r[i];
      html += '<div class="ev-crit"><div class="ev-cab"><span>' + e2(cr.es) + '</span><b class="' + (v ? "" : "vacio") + '">' + (v ? fmtNota(v) : "—") + '</b></div>' + termometro(i, v) + '</div>';
      if (escala() === 15) {
        (HOJA[i] || []).forEach(function (G) { html += grupo(G, e); });
        var np = palabras(e.nc[i]).length;
        if (cr.es !== "Dulzor") html += '<div class="ev-nota-crit"><label for="nc-' + i + '">Notas de ' + e2(cr.es.toLowerCase()) + '</label>' +
          '<textarea id="nc-' + i + '" data-nota="' + i + '"' + (lock ? " readonly" : "") + ' rows="2" maxlength="120" autocomplete="off" placeholder="Escribe tu nota (hasta ' + MAX_PALABRAS + ' palabras)">' + e2(e.nc[i] || "") + '</textarea>' +
          '<span class="nc-cont' + (np >= MAX_PALABRAS ? " lleno" : "") + '" id="nc-cont-' + i + '">' + np + '/' + MAX_PALABRAS + ' palabras</span></div>';
      } else if (GRUPOS[i]) html += grupo(GRUPOS[i], e);
    });
    if (escala() !== 15) html += '<div class="ev-notas"><label for="ev-notas">Notas de la catación <span>(opcional)</span></label>' +
      '<textarea id="ev-notas"' + (lock ? " readonly" : "") + ' maxlength="300" rows="2" placeholder="Ej. Frutos secos, fondo a algarrobina, final largo">' + e2(e.n || "") + '</textarea></div>';
    html += '<div class="ev-tazas"><h3>Tazas de la muestra (' + e.tz.length + ')</h3>' +
      '<p class="sub">Elige el estado de cada taza. No uniforme resta 2 puntos y defectuosa resta 4.</p><div class="taza-lista">' +
      e.tz.map(function (t, k) {
        var ops = [["Uniforme", "✓"], ["No uniforme", "−2"], ["Defectuosa", "−4"]];
        return '<div class="taza-fila2 t' + t + '" role="radiogroup" aria-label="Taza ' + (k + 1) + '">' +
          '<span class="taza-nom"><span aria-hidden="true">☕</span> Taza ' + (k + 1) + '</span><div class="taza-ops">' +
          ops.map(function (o, j) {
            return '<button type="button" role="radio" class="taza-op op' + j + (t === j ? " sel" : "") + '" aria-checked="' + (t === j) + '" data-taza="' + k + '" data-est="' + j + '">' +
              '<span class="op-nom">' + o[0] + '</span><span class="op-val">' + o[1] + '</span></button>';
          }).join("") + '</div></div>';
      }).join("") + '</div></div>' +
      '';
    if (!lock) {
      var fo2 = faltanOpciones(e), listo = !faltan && !fo2.length && !!yo.nombre;
      html += '<div class="ev-confirmar">' + (confirmando && listo
        ? '<p class="ev-conf-pregunta"><b>¿Confirmas esta evaluación?</b> Puntaje <b>' + fmt(result(s).score) + '</b> · ' + e2(band(result(s).score).t.split(" · ")[1] || "") +
          '. Después de confirmar <b>no podrás editarla</b>.</p><div class="ev-conf-btns"><button type="button" class="ev-conf-no" id="ev-conf-no">Revisar</button><button type="button" class="primary" id="ev-conf-si">Sí, confirmar y guardar</button></div>'
        : '<button type="button" class="primary ev-conf-btn" id="ev-confirmar"' + (listo ? "" : " disabled") + '>Confirmar y guardar</button>' +
          '<p class="sub">' + (listo ? "Revisa todo antes de confirmar: luego no se puede editar." : !yo.nombre ? "Escribe tu nombre arriba para poder confirmar." : faltan ? (faltan === 1 ? "Falta 1 criterio por calificar para poder confirmar." : "Faltan " + faltan + " criterios por calificar para poder confirmar.") : "Elige la opción que falta en los descriptores para poder confirmar.") + '</p>') +
        '</div><div class="presets"><button type="button" class="danger" id="ev-vaciar">Borrar evaluación</button></div>';
    }
    tarjeta.innerHTML = html;
    Array.prototype.forEach.call(tarjeta.querySelectorAll("details.desc-grupo"), function (d, n) {
      var k = d.querySelector(".desc-chip") && d.querySelector(".desc-chip").dataset.k;
      if (abiertos[k]) d.open = true;
      d.addEventListener("toggle", function () { abiertos[k] = d.open; });
    });
    if (!lock) armButton(document.getElementById("ev-vaciar"), "Borrar evaluación", function () {
      var s2 = S(); s2.ev = null; s2.cups = []; ev(s2); guardar();
    });
    // sin evaluación completa no hay puntaje que mostrar
    vacio.hidden = true;
  }
  function guardar() { var s = S(); sincronizar(s); persist(); programarEnvio(s); openDetail(); }

  /* ---------- Interacción ---------- */
  function confirmar() {
    var s = S(), e = ev(s);
    if (e.ok) return;
    if (!yo.nombre) { aviso2("Escribe el nombre del evaluador."); return; }
    if (!completa(e) || faltanOpciones(e).length) { confirmando = false; pintar(); return; }
    e.ok = true; e.okAt = new Date().toISOString(); confirmando = false;
    sincronizar(s); persist(); programarEnvio(s); openDetail();
    aviso2("Evaluación confirmada. Se está guardando en el servidor.");
  }
  function fijar(i, v) {
    if (bloqueada()) return;
    var e = ev(S()); v = cuarto(Math.min(escala(), Math.max(1, v)));
    if (e.r[i] === v) return;
    e.r[i] = v; guardar();
  }
  tarjeta.addEventListener("click", function (evn) {
    var b = evn.target.closest("button"); if (!b) return;
    if (b.id === "ev-nom-ok") { guardarNombre(); return; }
    if (b.id === "ev-otra") {
      if (b.classList.contains("armed")) { otraPersona(); return; }
      b.classList.add("armed"); b.textContent = "Toca otra vez: se vacía este celular";
      setTimeout(function () { b.classList.remove("armed"); b.textContent = "Soy otra persona"; }, 4000);
      return;
    }
    if (b.id === "ev-nom-cambiar") { editarNombre = true; pintar(); var i = document.getElementById("ev-nom"); if (i) i.focus(); return; }
    if (b.id === "ev-confirmar") { confirmando = true; pintar(); var q = document.getElementById("ev-conf-si"); if (q) q.scrollIntoView({ block: "center", behavior: "smooth" }); return; }
    if (b.id === "ev-conf-no") { confirmando = false; pintar(); return; }
    if (b.id === "ev-conf-si") { confirmar(); return; }
    if (b.id === "ev-recatar") {
      if (!ES_ADMIN) return;
      if (!b.classList.contains("armed")) {
        b.classList.add("armed"); b.textContent = "Toca otra vez para desbloquear y editar";
        setTimeout(function () { b.classList.remove("armed"); b.textContent = "Volver a catar (admin)"; }, 4000);
        return;
      }
      var er = ev(S()); er.ok = false; delete er.okAt; delete er.srv;
      var kr = config.clave + "#" + current; if (pendientes[kr]) { delete pendientes[kr]; lsSet("cva-pendientes", pendientes); }
      estado = { tipo: "", txt: "" };
      sincronizar(S()); persist(); openDetail();
      aviso2("Evaluación desbloqueada. Corrígela y vuelve a confirmar para reemplazar la guardada.");
      return;
    }
    if (bloqueada()) return; // confirmada: ya no se edita
    var e = ev(S());
    if (b.dataset.v) { fijar(+b.dataset.i, +b.dataset.v); return; }
    if (b.dataset.tueste) { e.d.tu = e.d.tu[0] === b.dataset.tueste ? [] : [b.dataset.tueste]; guardar(); return; }
    if (b.dataset.taza !== undefined) { var k = +b.dataset.taza, est = +b.dataset.est; if (e.tz[k] !== est) { e.tz[k] = est; guardar(); } return; }
    if (b.dataset.d) {
      var G = grupoPorK(b.dataset.k), lista = e.d[b.dataset.k], max = G.max;
      if (G.hoja && PADRE_HOJA[b.dataset.d]) { // opción de una línea: solo una por línea (no cuenta para el límite)
        var padre = PADRE_HOJA[b.dataset.d], ya = lista.indexOf(b.dataset.d) >= 0;
        HIJOS_HOJA[padre].forEach(function (h) { var j = lista.indexOf(h); if (j >= 0) lista.splice(j, 1); });
        if (!ya) lista.push(b.dataset.d);
        if (lista.indexOf(padre) < 0) lista.push(padre);
        guardar(); return;
      }
      var pos = lista.indexOf(b.dataset.d);
      if (pos >= 0) {
        lista.splice(pos, 1);
        var mapa = escala() === 15 ? HIJOS_HOJA : HIJOS;
        (mapa[b.dataset.d] || []).forEach(function (h) { var j = lista.indexOf(h); if (j >= 0) lista.splice(j, 1); }); // al quitar el atributo se quitan sus opciones
      }
      else if (max === 0) lista.push(b.dataset.d); // la hoja no pone límite
      else if (max === 1) { lista.length = 0; lista.push(b.dataset.d); }
      else if (G.soloBase && G.lista.every(function (d) { return d[0] !== b.dataset.d; })) lista.push(b.dataset.d); // opción de Dulce: no cuenta
      else if (cuentan(G, lista) < max) lista.push(b.dataset.d);
      else { aviso2(G.hoja ? "Puedes marcar hasta " + max + " descriptores principales. Quita uno para cambiarlo." : "Puedes elegir hasta " + max + ". Quita uno para cambiarlo."); return; }
      guardar();
    }
  });
  // Notas libres: se guardan sin volver a pintar la tarjeta (para no perder lo que se escribe)
  tarjeta.addEventListener("input", function (evn) {
    if (bloqueada()) return;
    if (evn.target.dataset.nota !== undefined) {
      var i = +evn.target.dataset.nota, t = evn.target.value, w = palabras(t);
      if (w.length > MAX_PALABRAS) { t = w.slice(0, MAX_PALABRAS).join(" "); evn.target.value = t; aviso2("Máximo " + MAX_PALABRAS + " palabras por nota."); }
      var s0 = S(); ev(s0).nc[i] = t.slice(0, 120);
      var n = Math.min(MAX_PALABRAS, palabras(t).length), c = document.getElementById("nc-cont-" + i);
      if (c) { c.textContent = n + "/" + MAX_PALABRAS + " palabras"; c.classList.toggle("lleno", n >= MAX_PALABRAS); }
      persist(); programarEnvio(s0);
      return;
    }
    if (evn.target.id !== "ev-notas") return;
    var s = S(); ev(s).n = evn.target.value.slice(0, 300); persist(); programarEnvio(s);
  });
  // Arrastrar o tocar sobre el termómetro
  var arrastrando = null;
  function valorDesde(el, x) {
    var r = el.querySelector(".termo-tubo").getBoundingClientRect();
    var f = (x - r.left) / r.width;
    var max = escala(); return Math.min(max, Math.max(1, cuarto(f * max + 0.5)));
  }
  tarjeta.addEventListener("pointerdown", function (evn) {
    var t = evn.target.closest(".termo"); if (!t || bloqueada()) return;
    arrastrando = +t.dataset.i; evn.preventDefault();
    fijar(arrastrando, valorDesde(t, evn.clientX));
  });
  window.addEventListener("pointermove", function (evn) {
    if (arrastrando === null) return;
    var t = tarjeta.querySelector('.termo[data-i="' + arrastrando + '"]'); if (t) fijar(arrastrando, valorDesde(t, evn.clientX));
  });
  window.addEventListener("pointerup", function () { arrastrando = null; });
  tarjeta.addEventListener("keydown", function (evn) {
    var t = evn.target.closest(".termo"); if (!t || bloqueada()) return;
    var i = +t.dataset.i, v = ev(S()).r[i] || Math.ceil(escala() / 2);
    if (evn.key === "ArrowRight" || evn.key === "ArrowUp") { evn.preventDefault(); fijar(i, v + paso()); }
    else if (evn.key === "ArrowLeft" || evn.key === "ArrowDown") { evn.preventDefault(); fijar(i, v - paso()); }
    else return;
    var nuevo = tarjeta.querySelector('.termo[data-i="' + i + '"]'); if (nuevo) nuevo.focus();
  });
  /* Otra persona usará este celular: empieza vacía, con un código de catador nuevo.
     Lo que la persona anterior ya guardó en el servidor se conserva para el admin. */
  function otraPersona() {
    if (Object.keys(pendientes).length) {
      enviarPendientes();
      aviso2("Aún se están guardando tus evaluaciones. Espera a ver «Guardado en el servidor» y vuelve a intentarlo.");
      return;
    }
    ["cva-catador", "cva-pendientes", "cva-mesas-guardadas", "cva-mesa-actual", STORE].forEach(function (k) {
      try { localStorage.removeItem(k); } catch (e) {}
    });
    location.href = location.pathname; // vuelve a la lista de tareas, sin nada registrado
  }
  function guardarNombre() {
    var v = (document.getElementById("ev-nom") || {}).value || "";
    v = v.trim().slice(0, 60);
    if (!v) { aviso2("Escribe el nombre del evaluador."); return; }
    yo.nombre = v; lsSet("cva-catador", yo); editarNombre = false;
    pintar(); enviarPendientes();
  }
  tarjeta.addEventListener("keydown", function (evn) { if (evn.target.dataset && evn.target.dataset.nota !== undefined && evn.key === "Enter") { evn.preventDefault(); return; } });
  tarjeta.addEventListener("keydown", function (evn) { if (evn.target.id === "ev-nom" && evn.key === "Enter") { evn.preventDefault(); guardarNombre(); } });
  function aviso2(t) {
    Array.prototype.forEach.call(document.querySelectorAll(".ev-aviso"), function (x) { x.remove(); }); // un aviso a la vez
    var d = document.createElement("div");
    d.className = "ev-aviso"; d.setAttribute("role", "status"); d.textContent = t;
    document.body.append(d); setTimeout(function () { d.remove(); }, 3000);
  }

  /* ---------- Engancharse a la pantalla de la muestra ---------- */
  var abrirOriginal = openDetail;
  openDetail = function () {
    var s = S(); ev(s); sincronizar(s);
    MAX_CUPS = window.cvaTazas ? window.cvaTazas(current) : MAX_CUPS;
    Array.prototype.forEach.call(document.querySelectorAll(".ui-max"), function (el) { el.textContent = MAX_CUPS; });
    abrirOriginal();
    pintar();
    var lleno = s.cups.length > 0;
    var grid = document.getElementById("d-grid"); grid.hidden = !lleno; grid.style.display = lleno ? "" : "none";
    if (window.cvaPintarFila) window.cvaPintarFila(); // avance de cada mesa al día
  };
  // Si la página ya abrió en una muestra, se vuelve a dibujar con la evaluación.
  if (!document.getElementById("view-detail").hidden) openDetail();
  window.cvaEvTexto = function (s) { // para exportar a Excel
    var e = ev(s);
    return { fx: e.d.fx.join(", "), fc: e.d.fc.join(", "), sc: e.d.sc.join(", "), ax: e.d.ax.join(", "), mc: e.d.mc.join(", "), tu: e.d.tu.join(", "), fr: e.d.fr.join(", "), ar: e.d.ar.join(", "), sa: e.d.sa.join(", "), pg: e.d.pg.join(", "), ac: e.d.ac.join(", "), bo: e.d.bo.join(", ") };
  };
})(window.CVA_ADMIN);
