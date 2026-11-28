/* =====================================================================
   Barra superior, menú lateral del admin y barra de puntaje en celular.
   Se carga después de config.js; solo agrega elementos de navegación.
   ===================================================================== */
(function cvaUI(ADMIN) {
  var ICON = {
    menu: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M4 7h16M4 12h16M4 17h16"/></svg>',
    panel: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M3 11l9-7 9 7v9a1 1 0 0 1-1 1h-5v-6h-6v6H4a1 1 0 0 1-1-1z"/></svg>',
    tareas: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="5" y="4" width="14" height="17" rx="2"/><path d="M9 4V3h6v1M9 10h6M9 14h6M9 18h3"/></svg>',
    taza: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M4 9h13v5a5 5 0 0 1-5 5H9a5 5 0 0 1-5-5z"/><path d="M17 10h1.5a2.5 2.5 0 0 1 0 5H17"/><path d="M8 3c0 1.5 1 1.5 1 3M12 3c0 1.5 1 1.5 1 3"/></svg>',
    salir: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M15 4h3a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2h-3M10 17l5-5-5-5M15 12H4"/></svg>'
  };
  var logoImg = document.querySelector("img.logo");
  var logoSrc = logoImg ? logoImg.getAttribute("src") : "";
  function logo() { var i = document.createElement("img"); i.className = "ui-logo"; i.alt = "Café & Cacao"; i.src = logoSrc; return i; }

  /* ---------- Barra superior ---------- */
  var top = document.createElement("div");
  top.className = "ui-top";
  if (ADMIN) {
    var hamb = document.createElement("button");
    hamb.type = "button"; hamb.className = "ui-icon-btn ui-hamb"; hamb.setAttribute("aria-label", "Abrir menú"); hamb.innerHTML = ICON.menu;
    top.append(hamb);
  }
  top.append(logo());
  var esp = document.createElement("div"); esp.className = "ui-esp"; top.append(esp);
  var cambiarTop = document.createElement("button");
  cambiarTop.type = "button"; cambiarTop.className = "ui-cambiar"; cambiarTop.textContent = "Cambiar mesa"; cambiarTop.hidden = true;
  function botonCambiar() {
    return Array.prototype.filter.call(document.querySelectorAll("#view-home .mesa-chip button"), function (b) { return b.textContent === "Cambiar mesa"; })[0];
  }
  cambiarTop.addEventListener("click", function () { var b = botonCambiar(); if (b) b.click(); });
  if (!ADMIN) top.append(cambiarTop);
  if (window.CVA_VISTA_CATADOR) { // hay sesión de admin, pero este enlace es el de catadores
    var irAdmin = document.createElement("a");
    irAdmin.className = "btn ui-cambiar"; irAdmin.href = "./?admin=1#configurar"; irAdmin.textContent = "Ir al admin";
    top.append(irAdmin);
  }
  var quien = document.createElement("div"); quien.className = "ui-quien"; top.append(quien);
  var avatar = document.createElement("div"); avatar.className = "ui-avatar"; avatar.setAttribute("aria-hidden", "true");
  avatar.textContent = ADMIN ? "AD" : "";
  if (!ADMIN) avatar.innerHTML = ICON.taza.replace("<svg ", '<svg width="20" height="20" ');
  top.append(avatar);
  document.body.prepend(top);

  /* ---------- Menú lateral (solo admin) ---------- */
  var side = null, velo = null;
  if (ADMIN) {
    document.body.classList.add("ui-con-menu");
    side = document.createElement("nav");
    side.className = "ui-side"; side.setAttribute("aria-label", "Menú de administración");
    side.append(logo());
    function item(id, texto, icono, accion) {
      var b = document.createElement(accion ? "button" : "a");
      if (accion) { b.type = "button"; b.addEventListener("click", function () { accion(); cerrar(); }); }
      b.className = "ui-nav"; b.dataset.nav = id; b.innerHTML = icono + "<span>" + texto + "</span>";
      side.append(b); return b;
    }
    item("inicio", "Panel de muestras", ICON.panel, function () { navigate("inicio"); });
    item("configurar", "Tareas y mesas", ICON.tareas, function () { navigate("configurar"); });
    item("resultados", "Resultados", ICON.panel.replace('d="M3 11l9-7 9 7v9a1 1 0 0 1-1 1h-5v-6h-6v6H4a1 1 0 0 1-1-1z"', 'd="M4 20V10M10 20V4M16 20v-7M22 20H2"'), function () {
      navigate("configurar");
      setTimeout(function () { var r = document.getElementById("res-card"); if (r) r.scrollIntoView({ behavior: "smooth", block: "start" }); }, 50);
    });
    var catar = item("catar", "Catar como evaluador", ICON.taza, null); catar.href = "./"; // vista de catador, con su nombre de evaluador
    var sep = document.createElement("div"); sep.className = "ui-sep"; side.append(sep);
    var out = item("salir", "Cerrar sesión", ICON.salir, null); out.href = "admin.php?salir=1";
    velo = document.createElement("div"); velo.className = "ui-velo"; velo.hidden = true;
    velo.addEventListener("click", cerrar);
    document.body.append(velo, side);
    hamb.addEventListener("click", function () { side.classList.add("abierto"); velo.hidden = false; });
  }
  function cerrar() { if (side) { side.classList.remove("abierto"); velo.hidden = true; } }

  /* ---------- Barra de puntaje fija en la muestra (celular) ---------- */
  var barra = document.createElement("div");
  barra.className = "ui-barra"; barra.hidden = true; barra.setAttribute("aria-live", "polite");
  barra.innerHTML = '<b id="ui-score">—</b><span class="ui-taza" id="ui-taza"></span><span class="pill" id="ui-band"></span>';
  document.body.append(barra);
  function actualizarBarra() {
    var det = document.getElementById("view-detail");
    var enDetalle = det && !det.hidden;
    barra.hidden = !enDetalle;
    if (!enDetalle) return;
    var sc = document.getElementById("score"), bd = document.getElementById("band");
    var m = typeof S === "function" ? S() : null;
    var lista = m && m.cups.length > 0;
    document.getElementById("ui-score").textContent = lista && sc ? sc.textContent : "—";
    var b = document.getElementById("ui-band");
    b.textContent = lista && bd ? (bd.textContent.split(" · ")[1] || bd.textContent) : "Pendiente";
    b.className = "pill" + (lista && bd && bd.classList.contains("low") ? " low" : "");
    var faltan = m && m.ev ? m.ev.r.filter(function (v) { return !(v >= 1); }).length : 8;
    var muestra = ((document.getElementById("d-desc") || {}).value || "").trim() || "Muestra";
    var t = document.getElementById("ui-taza");
    t.textContent = muestra; t.append(document.createElement("br"), lista ? "Puntaje afectivo" : "Faltan " + faltan + " criterios");
  }
  ["score", "band", "ev-card"].forEach(function (id) {
    var el = document.getElementById(id);
    if (el) new MutationObserver(actualizarBarra).observe(el, { childList: true, characterData: true, subtree: true, attributes: true });
  });

  /* ---------- Estado según la pantalla ---------- */
  function actualizar() {
    var vistaCfg = document.getElementById("view-config");
    var activo = vistaCfg && !vistaCfg.hidden ? "configurar" : "inicio";
    if (side) Array.prototype.forEach.call(side.querySelectorAll(".ui-nav"), function (n) { n.classList.toggle("activo", n.dataset.nav === activo); });
    var m = (document.getElementById("mesa-label") || {}).textContent || "";
    var c = document.querySelector("#tarea-cinta .pill");
    var det = [c ? c.textContent : "", m && m !== "Mesa —" ? m : ""].filter(Boolean).join(" · ");
    quien.textContent = ADMIN ? "Admin" : "Catador";
    var sm = document.createElement("small"); sm.textContent = det; quien.append(sm);
    // Mesa con un solo café: sin Anterior/Siguiente y el nombre lo define el admin.
    var una = typeof N_SAMPLES !== "undefined" && N_SAMPLES === 1;
    var nav = document.querySelector("#view-detail .navbtns");
    if (nav) { nav.hidden = una; nav.style.display = una ? "none" : ""; }
    var back = document.getElementById("back");
    if (back) { if (!back.dataset.orig) back.dataset.orig = back.textContent; back.textContent = "← Resumen de la tarea"; }
    var desc = document.getElementById("d-desc");
    if (desc && !ADMIN) { desc.readOnly = true; desc.setAttribute("aria-readonly", "true"); desc.style.background = "var(--bg)"; }
    var bc = botonCambiar();
    cambiarTop.hidden = !bc || bc.hidden || !!document.getElementById("view-mesas") && !document.getElementById("view-mesas").hidden;
    actualizarBarra();
  }
  var rutaPrevia = route;
  route = function () { rutaPrevia(); actualizar(); };
  window.addEventListener("resize", actualizarBarra);

  /* Miga "Inicio" sobre el título del panel */
  var h1 = document.querySelector("#view-home h1");
  if (h1) { var crumb = document.createElement("p"); crumb.className = "ui-crumb"; crumb.textContent = "Inicio"; h1.before(crumb); }

  actualizar();
})(window.CVA_ADMIN);
