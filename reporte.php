<?php
/* Reporte de evaluación por muestra (lote), en el estilo del reporte de catación de Cropster.
   Solo para el admin. Si faltan datos del lote, primero los pide; luego se imprime o se guarda como PDF.
   ?tarea=ID            todas las muestras de la tarea
   &mesa=N&im=I         una sola muestra
   &imprimir=1          abre el cuadro de impresión al cargar (si no falta nada)
   &pdf=1               descarga el PDF al cargar (si no falta nada) */
require __DIR__ . '/lib.php';
cva_sin_cache();
if (!cva_es_admin()) { header('Location: ./admin.php'); exit; }

function h($s) { return htmlspecialchars((string) $s, ENT_QUOTES, 'UTF-8'); }
function num($v, $dec = 2) { return number_format((float) $v, $dec, ',', '.'); }

const CAMPOS = [ // datos del lote que se piden por muestra
    'lote' => ['Código de lote', 'Ej. SG-2307'],
    'codigo' => ['Código de la muestra', 'Ej. P30414'],
    'tipo' => ['Tipo de muestra', ''],
    'peso' => ['Peso (g)', 'Ej. 300'],
    'peso_m' => ['Peso muestra (g)', 'Ej. 300'],
];
const TIPOS_MUESTRA = ['Oferta', 'Pre-embarque', 'Embarque', 'Tipo', 'Llegada', 'Otra'];

$tareaId = (string) ($_REQUEST['tarea'] ?? '');
$soloMesa = isset($_REQUEST['mesa']) ? (string) $_REQUEST['mesa'] : null;
$soloIm = isset($_REQUEST['im']) ? (int) $_REQUEST['im'] : null;

$d = cva_leer_tareas();
$ti = null;
foreach ($d['tareas'] as $i => $t) if ($t['id'] === $tareaId) $ti = $i;
if ($ti === null) { http_response_code(404); echo 'La tarea no existe.'; exit; }

/* ---------- Guardar los datos que faltaban ---------- */
$guardado = false; $errorGuardar = '';
if ($_SERVER['REQUEST_METHOD'] === 'POST') {
    if (!hash_equals(cva_token(), (string) ($_POST['token'] ?? ''))) $errorGuardar = 'La sesión cambió. Recarga la página.';
    else {
        foreach ((array) ($_POST['m'] ?? []) as $clave => $vals) {
            [$mesaNum, $im] = array_pad(explode('|', (string) $clave, 2), 2, '');
            $im = (int) $im;
            foreach ($d['tareas'][$ti]['mesas'] as $k => $m) {
                if ((string) $m['mesa'] !== $mesaNum || $im < 0 || $im >= count($m['muestras'])) continue;
                if (isset($vals['cafe'])) $d['tareas'][$ti]['mesas'][$k]['muestras'][$im] = mb_substr(trim((string) $vals['cafe']), 0, 80);
                $datos = $m['datos'][$im] ?? [];
                foreach (array_keys(CAMPOS) as $c) if (isset($vals[$c])) $datos[$c] = mb_substr(trim((string) $vals[$c]), 0, 60);
                if (!isset($d['tareas'][$ti]['mesas'][$k]['datos']) || !is_array($d['tareas'][$ti]['mesas'][$k]['datos'])) $d['tareas'][$ti]['mesas'][$k]['datos'] = [];
                $d['tareas'][$ti]['mesas'][$k]['datos'][$im] = $datos;
                // las posiciones sin datos quedan como objeto vacío
                for ($j = 0; $j < count($m['muestras']); $j++) if (!isset($d['tareas'][$ti]['mesas'][$k]['datos'][$j])) $d['tareas'][$ti]['mesas'][$k]['datos'][$j] = [];
                ksort($d['tareas'][$ti]['mesas'][$k]['datos']);
            }
        }
        if (cva_guardar_tareas($d)) $guardado = true; else $errorGuardar = 'No se pudo guardar en el servidor.';
    }
}
$tarea = $d['tareas'][$ti];
$escala = cva_escala($tarea);
$ABR = ['Fr', 'Ar', 'Sa', 'Pg', 'Ac', 'Du', 'Bo', 'Ge'];
$CRIT = ['Fragancia', 'Aroma', 'Sabor', 'Post gusto', 'Acidez', 'Dulzor', 'Sensación en boca', 'General'];

/* ---------- Muestras del reporte y sus evaluaciones ---------- */
$evals = array_values(array_filter(cva_leer_evaluaciones(), function ($e) use ($tareaId) { return $e['tarea'] === $tareaId; }));
$muestras = [];
foreach ($tarea['mesas'] as $m) {
    foreach ($m['muestras'] as $im => $cafe) {
        if ($soloMesa !== null && ((string) $m['mesa'] !== $soloMesa || $im !== $soloIm)) continue;
        $ev = array_values(array_filter($evals, function ($e) use ($m, $im) { return (string) $e['mesa'] === (string) $m['mesa'] && (int) ($e['im'] ?? 0) === $im; }));
        usort($ev, function ($a, $b) { return strcmp($a['actualizado'], $b['actualizado']); });
        $muestras[] = ['mesa' => (string) $m['mesa'], 'im' => $im, 'cod' => str_pad((string) ($im + 1), 3, '0', STR_PAD_LEFT),
                       'cafe' => (string) $cafe, 'datos' => $m['datos'][$im] ?? [], 'tazas' => cva_tazas_de($m, $im), 'ev' => $ev];
    }
}

/* ¿Qué falta registrar? */
$faltan = [];
foreach ($muestras as $x) {
    $f = [];
    if (trim($x['cafe']) === '') $f[] = 'cafe';
    foreach (array_keys(CAMPOS) as $c) if (trim((string) ($x['datos'][$c] ?? '')) === '') $f[] = $c;
    if ($f) $faltan[$x['mesa'] . '|' . $x['im']] = $f;
}

/* Radar de los 8 criterios (SVG) */
function radar($valores, $max, $etiquetas) {
    $cx = 230; $cy = 165; $R = 118; $n = count($etiquetas);
    $pt = function ($i, $v) use ($cx, $cy, $R, $n, $max) {
        $a = -M_PI / 2 + 2 * M_PI * $i / $n; $r = $R * max(0, min($max, $v)) / $max;
        return [round($cx + $r * cos($a), 1), round($cy + $r * sin($a), 1)];
    };
    $s = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 460 330" width="920" height="660" font-family="Helvetica, Arial, sans-serif"><rect width="460" height="330" fill="#fff"/><g stroke="#bbb" fill="none" stroke-width="1">';
    $paso = $max === 15 ? 3 : 2;
    for ($k = $paso; $k <= $max; $k += $paso) {
        $p = []; for ($i = 0; $i < $n; $i++) $p[] = implode(',', $pt($i, $k));
        $s .= '<polygon points="' . implode(' ', $p) . '"/>';
    }
    for ($i = 0; $i < $n; $i++) { [$x, $y] = $pt($i, $max); $s .= "<line x1=\"$cx\" y1=\"$cy\" x2=\"$x\" y2=\"$y\" stroke=\"#333\"/>"; }
    $s .= '</g><g font-size="9" fill="#555">';
    for ($k = $paso; $k <= $max; $k += $paso) { [$x, $y] = $pt(0, $k); $s .= '<text x="' . ($x + 4) . '" y="' . ($y + 3) . '">' . $k . '</text>'; }
    $s .= '</g>';
    $p = []; foreach ($valores as $i => $v) $p[] = implode(',', $pt($i, $v));
    $s .= '<polygon points="' . implode(' ', $p) . '" fill="rgba(51,102,204,.12)" stroke="#3366cc" stroke-width="1.6"/>';
    foreach ($valores as $i => $v) { [$x, $y] = $pt($i, $v); $s .= "<circle cx=\"$x\" cy=\"$y\" r=\"2.6\" fill=\"#3366cc\"/>"; }
    $s .= '<g font-size="12.5" fill="#222">';
    foreach ($etiquetas as $i => $t) {
        [$x, $y] = $pt($i, $max * 1.13);
        $anc = abs($x - $cx) < 8 ? 'middle' : ($x > $cx ? 'start' : 'end');
        $s .= '<text x="' . $x . '" y="' . ($y + 4) . '" text-anchor="' . $anc . '">' . h($t) . '</text>';
    }
    // como imagen: así sale igual en pantalla, al imprimir y en el PDF descargado
    return '<img class="radar" alt="Gráfico radial del promedio" src="data:image/svg+xml;base64,' . base64_encode($s . '</g></svg>') . '">';
}

/* Texto de notas armado con los descriptores (como "Notas: Frutos secos, Base: Nueces…") */
function juntar($ev, $claves) {
    $c = [];
    $ren = ['Áspera' => 'Áspero', 'Aceitosa' => 'Oleoso', 'Secante' => 'Astringente', 'Metálica' => 'Metálico']; // mismo concepto, un solo nombre
    foreach ($ev as $e) foreach ($claves as $k) foreach (($e['d'][$k] ?? []) as $x) { $x = $ren[$x] ?? $x; $c[$x] = ($c[$x] ?? 0) + 1; }
    arsort($c);
    return $c;
}
function lista($c, $conteo) {
    return implode(', ', array_map(function ($k) use ($c, $conteo) { return h($k) . ($conteo && $c[$k] > 1 ? ' (' . $c[$k] . ')' : ''); }, array_keys($c)));
}

$titulo = trim($tarea['tipo'] . ' ' . ($tarea['detalle'] ?? ''));
$imprimir = !empty($_GET['imprimir']) && !$faltan && !$errorGuardar;
$pdfAuto = !empty($_REQUEST['pdf']) && !$faltan && !$errorGuardar;
$lotes = array_values(array_filter(array_map(function ($x) { return $x['datos']['lote'] ?? ''; }, $muestras)));
$nombrePdf = 'Reporte-' . trim(preg_replace('/[^A-Za-z0-9]+/', '-', count($muestras) === 1 && $lotes ? $lotes[0] : strtr($titulo, ['Á'=>'A','É'=>'E','Í'=>'I','Ó'=>'O','Ú'=>'U','Ñ'=>'N','á'=>'a','é'=>'e','í'=>'i','ó'=>'o','ú'=>'u','ñ'=>'n','Ü'=>'U','ü'=>'u'])), '-') . '.pdf';
?><!DOCTYPE html>
<html lang="es">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="robots" content="noindex">
<title>Reporte · <?= h($titulo) ?></title>
<style>
@page { size: A4; margin: 14mm 14mm 16mm; }
* { box-sizing: border-box; }
body { margin: 0; background: #eceaf0; color: #222; font: 12px/1.35 Helvetica, Arial, sans-serif; }
.hoja { width: 210mm; min-height: 297mm; margin: 16px auto; background: #fff; padding: 14mm 14mm 16mm; box-shadow: 0 2px 10px rgba(0,0,0,.12); position: relative; }
.cab { display: flex; justify-content: space-between; align-items: flex-start; gap: 16px; border-bottom: 1px solid #222; padding-bottom: 6px; }
.cab h1 { font-size: 20px; margin: 0; line-height: 1.25; }
.cab img { height: 42px; }
.info { margin: 12px 0 18px; border-collapse: collapse; font-size: 11px; }
.info th { text-align: left; padding: 1px 28px 1px 0; }
h2 { font-size: 15px; margin: 18px 0 6px; }
.res { width: 100%; border-collapse: collapse; font-size: 11px; }
.res td { background: #e5e5e5; padding: 4px 6px; border-bottom: 2px solid #fff; }
.res td.n { text-align: center; width: 92px; white-space: nowrap; vertical-align: middle; }
.res td.n small { display: block; font-size: 9.5px; color: #555; }
.crit { width: 100%; border-collapse: collapse; font-size: 11px; margin-top: 4px; }
.crit th { color: #888; font-weight: 400; padding: 3px 2px; text-align: right; border-bottom: 1px solid #ddd; }
.crit td { padding: 4px 2px; text-align: right; border-bottom: 1px solid #222; }
.crit td.izq, .crit th.izq { text-align: left; }
.ley { color: #888; font-size: 9.5px; margin: 6px 0; }
.dn { width: 100%; border-collapse: collapse; font-size: 11px; margin-top: 8px; }
.dn th { text-align: left; font-weight: 400; color: #888; width: 50%; padding: 3px 0; border-bottom: 1px solid #ddd; }
.dn td { vertical-align: top; padding: 5px 8px 6px 0; border-bottom: 1px solid #222; }
.graf { border: 1px solid #ccc; margin-top: 14px; text-align: center; padding: 6px 0 0; }
.radar { width: 96mm; height: auto; display: block; margin: 0 auto; }
.leyenda { text-align: center; font-size: 13px; margin: 4px 0 6px; }
.leyenda::before { content: ""; display: inline-block; width: 9px; height: 9px; border-radius: 50%; background: #3366cc; margin-right: 6px; }
.pie { position: absolute; left: 14mm; right: 14mm; bottom: 8mm; border-top: 1px solid #222; padding-top: 4px; font-size: 9.5px; display: flex; justify-content: space-between; }
.sinev { color: #888; font-style: italic; }
.salto { break-before: page; }
/* Pantalla: barra y formulario de datos */
.barra { max-width: 210mm; margin: 16px auto 0; display: flex; gap: 10px; align-items: center; flex-wrap: wrap; font: 14px system-ui, sans-serif; }
.barra button, .barra a { font: 700 14px system-ui, sans-serif; padding: 9px 16px; border-radius: 8px; border: 0; background: #7b3fa0; color: #fff; cursor: pointer; text-decoration: none; }
.barra a.sec { background: #fff; color: #7b3fa0; border: 1px solid #d9c8e6; }
.pide { max-width: 210mm; margin: 16px auto; background: #fff; border-radius: 12px; padding: 18px 20px; font: 14px/1.45 system-ui, sans-serif; box-shadow: 0 2px 10px rgba(0,0,0,.08); }
.pide h2 { font-size: 18px; margin: 0 0 4px; }
.pide p { color: #555; margin: 0 0 12px; }
.pide table { width: 100%; border-collapse: collapse; }
.pide th { text-align: left; font-size: 12px; color: #666; padding: 4px 6px; }
.pide td { padding: 4px 6px; vertical-align: top; }
.pide input, .pide select { width: 100%; font: 14px system-ui, sans-serif; padding: 7px 8px; border: 1.5px solid #ddd; border-radius: 6px; }
.pide .falta { border-color: #e0a100; background: #fff8e1; }
.pide .acc { margin-top: 12px; display: flex; gap: 10px; align-items: center; }
.pide button { font: 700 15px system-ui, sans-serif; padding: 10px 18px; border-radius: 8px; border: 0; background: #7b3fa0; color: #fff; cursor: pointer; }
.ok { color: #1f6b52; font-weight: 700; } .err { color: #a3342b; font-weight: 700; }
.exportando .hoja { width: 210mm; min-height: 296.5mm; margin: 0; box-shadow: none; }
@media print {
  body { background: #fff; }
  .barra, .pide { display: none !important; }
  .hoja { width: auto; min-height: 264mm; margin: 0; padding: 0 0 9mm; box-shadow: none; }
  .pie { left: 0; right: 0; bottom: 0; }
}
</style>
</head>
<body>
<div class="barra">
  <?php $bloq = $faltan ? ' disabled style="opacity:.5;cursor:not-allowed" title="Completa primero los datos que faltan"' : ''; ?>
  <button type="button" id="bajar-pdf"<?= $bloq ?>>Descargar PDF</button>
  <button type="button" onclick="window.print()"<?= $bloq ?>>Imprimir</button>
  <a class="sec" href="./?admin=1#configurar">Volver al panel</a>
  <span><?= count($muestras) ?> muestra(s) · <?= h($titulo) ?></span>
  <span id="pdf-msg" class="ok"></span>
</div>

<?php if ($faltan || $guardado || $errorGuardar): ?>
<form class="pide" method="post">
  <input type="hidden" name="token" value="<?= h(cva_token()) ?>">
  <?php if (!empty($_REQUEST['pdf'])): ?><input type="hidden" name="pdf" value="1"><?php endif; ?>
  <?php if ($faltan): ?>
  <h2>Faltan datos para el reporte</h2>
  <p>Registra los datos de cada lote (los campos en amarillo están vacíos). Se guardan en la tarea y no hay que volver a escribirlos.</p>
  <table>
    <tr><th>Mesa · Muestra</th><th>Café / productor</th><?php foreach (CAMPOS as $c) echo '<th>' . h($c[0]) . '</th>'; ?></tr>
    <?php foreach ($muestras as $x): $k = $x['mesa'] . '|' . $x['im']; if (!isset($faltan[$k])) continue; ?>
    <tr>
      <td style="white-space:nowrap;padding-top:12px"><b>Mesa <?= h($x['mesa']) ?></b> · <?= h($x['cod']) ?></td>
      <td><input name="m[<?= h($k) ?>][cafe]" value="<?= h($x['cafe']) ?>" maxlength="80" placeholder="Ej. Cooperativa Agraria Cafetalera Huadquiña"<?= trim($x['cafe']) === '' ? ' class="falta" required' : '' ?>></td>
      <?php foreach (CAMPOS as $c => $info): $v = (string) ($x['datos'][$c] ?? ''); $cl = trim($v) === '' ? ' class="falta"' : ''; ?>
      <td><?php if ($c === 'tipo'): ?>
        <select name="m[<?= h($k) ?>][tipo]"<?= $cl ?> required><option value="">Elige…</option><?php foreach (TIPOS_MUESTRA as $o) echo '<option' . ($v === $o ? ' selected' : '') . '>' . h($o) . '</option>'; ?></select>
      <?php else: ?>
        <input name="m[<?= h($k) ?>][<?= $c ?>]" value="<?= h($v) ?>" maxlength="60" placeholder="<?= h($info[1]) ?>"<?= $cl ?> required<?= in_array($c, ['peso', 'peso_m'], true) ? ' inputmode="decimal"' : '' ?>>
      <?php endif; ?></td>
      <?php endforeach; ?>
    </tr>
    <?php endforeach; ?>
  </table>
  <div class="acc"><button type="submit">Guardar y generar reporte</button>
  <?php endif; ?>
  <?php if ($guardado && !$faltan): ?><p class="ok">Datos guardados. El reporte ya está completo.</p><?php endif; ?>
  <?php if ($errorGuardar): ?><p class="err"><?= h($errorGuardar) ?></p><?php endif; ?>
  <?php if ($faltan): ?></div><?php endif; ?>
</form>
<?php endif; ?>

<?php if (!$muestras): ?><div class="pide"><p>Esta tarea no tiene muestras.</p></div><?php endif; ?>

<div id="hojas">
<?php foreach ($muestras as $n => $x):
    $dat = $x['datos'];
    $completas = array_values(array_filter($x['ev'], function ($e) { return !empty($e['completa']); }));
    $nc = count($completas);
    $prom = array_fill(0, 8, 0.0); $nuP = 0; $defP = 0; $puntajes = [];
    foreach ($completas as $e) { foreach ($e['r'] as $i => $v) $prom[$i] += $v / $nc; $nuP += $e['no_uniformes'] / $nc; $defP += $e['defectuosas'] / $nc; $puntajes[] = (float) $e['puntaje']; }
    $p = $nc ? array_sum($puntajes) / $nc : 0;
    $ultima = $x['ev'] ? end($x['ev'])['actualizado'] : $tarea['creada'];
    $titLote = 'Lote [' . ($dat['lote'] ?? '—') . '] ' . ($x['cafe'] !== '' ? $x['cafe'] : 'Muestra ' . $x['cod']) . (!empty($dat['codigo']) ? ' - ' . $dat['codigo'] : '');
    $notasD = [
        'Fragancia' => juntar($completas, ['fr', 'fx']), 'Aroma' => juntar($completas, ['ar', 'fc']), 'Sabor' => juntar($completas, ['sa', 'sc']),
        'Post gusto' => juntar($completas, ['pg']), 'Gustos predominantes' => juntar($completas, ['gp']), 'Acidez' => juntar($completas, ['ac', 'ax']), 'Cuerpo' => juntar($completas, ['bo', 'mc']),
        'Tueste' => juntar($completas, ['tu']),
    ];
    $libres = array_filter(array_map(function ($e) { return trim((string) ($e['n'] ?? '')); }, $completas));
?>
<div class="hoja<?= $n ? ' salto' : '' ?>">
  <div class="cab"><h1><?= h($titLote) ?></h1><img src="logo.png" alt="Café &amp; Cacao"></div>
  <table class="info">
    <tr><th>Tipo de muestra</th><td><?= h($dat['tipo'] ?? '—') ?></td></tr>
    <tr><th>Peso</th><td><?= isset($dat['peso']) && $dat['peso'] !== '' ? h($dat['peso']) . ' g' : '—' ?></td></tr>
    <tr><th>Peso muestra</th><td><?= isset($dat['peso_m']) && $dat['peso_m'] !== '' ? h($dat['peso_m']) . ' g' : '—' ?></td></tr>
    <tr><th>Estado</th><td><?= $nc ? 'Evaluado' : 'No evaluado' ?></td></tr>
    <tr><th>Mesa · Muestra</th><td><?= h($x['mesa']) ?> · <?= h($x['cod']) ?> (<?= $x['tazas'] ?> tazas)</td></tr>
    <tr><th>Formato</th><td><?= h(CVA_FORMATOS[(string) $escala]) ?></td></tr>
  </table>

  <h2>Análisis sensorial - <?= h($titulo) ?> - <?= h(date('Y-m-d H:i', strtotime($ultima))) ?></h2>
  <table class="res">
    <tr><td>Promedio</td><td class="n"><?php if ($nc): ?><b><?= num($p) ?></b><small><?= h(cva_calidad($p)) ?></small><?php else: ?>0<?php endif; ?></td><td>Mín (Valor entre el promedio y el puntaje menor)</td><td class="n"><?= $nc ? num(min($puntajes) - $p) : '-0' ?></td></tr>
    <tr><td>Máx (Valor entre el promedio y el puntaje mayor)</td><td class="n"><?= $nc ? num(max($puntajes) - $p) : '0' ?></td><td>Número de cataciones tenidas en cuenta para los resultados finales</td><td class="n"><?= $nc ?></td></tr>
  </table>
  <table class="crit">
    <tr><?php foreach ($ABR as $a) echo "<th>$a</th>"; ?><th>Tz</th><th>NU</th><th>Def</th><th>P</th></tr>
    <tr><?php foreach ($prom as $v) echo '<td>' . num($v) . '</td>'; ?><td><?= $x['tazas'] ?></td><td><?= num($nuP) ?></td><td><?= num($defP) ?></td><td><b><?= num($p) ?></b></td></tr>
  </table>
  <p class="ley">Descriptores: <?= implode(', ', array_map(function ($a, $c) { return "$a ... $c"; }, $ABR, $CRIT)) ?>, Tz ... Tazas, NU ... Tazas no uniformes (−2 c/u), Def ... Tazas defectuosas (−4 c/u), P ... Puntaje final. Escala de 1 a <?= $escala ?>.</p>

  <table class="dn">
    <tr><th>Descriptores</th><th>Notas</th></tr>
    <tr>
      <td><?php $hay = false; foreach ($notasD as $t => $c) { if (!$c) continue; $hay = true; echo '<b>' . h($t) . ':</b> ' . lista($c, $nc > 1) . '<br>'; } if (!$hay) echo '<span class="sinev">Sin descriptores</span>'; ?></td>
      <td><?php
        $partes = [];
        foreach (['Fragancia', 'Aroma', 'Sabor', 'Post gusto', 'Acidez', 'Cuerpo'] as $t) if ($notasD[$t]) $partes[] = $t . ': ' . implode(', ', array_slice(array_keys($notasD[$t]), 0, 3));
        echo $partes ? 'Notas: ' . h(implode('. ', $partes)) . '.' : '<span class="sinev">Sin notas</span>';
        foreach ($completas as $e) if (trim((string) ($e['n'] ?? '')) !== '') echo '<br><b>' . h($e['nombre']) . ':</b> ' . h($e['n']);
        // notas por criterio (formato 1–15)
        foreach ($completas as $e) {
            $nn = [];
            foreach (($e['nc'] ?? []) as $i => $t) if (trim((string) $t) !== '') $nn[] = '<i>' . h($CRIT[$i] ?? '') . ':</i> ' . h($t);
            if ($nn) echo '<br><b>' . h($e['nombre']) . ':</b> ' . implode(' · ', $nn);
        }
      ?></td>
    </tr>
  </table>

  <div class="graf"><?= radar($prom, $escala, $CRIT) ?><div class="leyenda">Promedio</div></div>

  <?php if ($x['ev']): ?>
  <h2>Cataciones por catador</h2>
  <table class="crit">
    <tr><th class="izq">Catador</th><?php foreach ($ABR as $a) echo "<th>$a</th>"; ?><th>NU</th><th>Def</th><th>P</th><th class="izq" style="padding-left:10px">Fecha</th></tr>
    <?php foreach ($x['ev'] as $e): ?>
    <tr><td class="izq"><?= h($e['nombre']) ?></td><?php foreach ($e['r'] as $v) echo '<td>' . ($v === null ? '—' : ($v == floor($v) ? (int) $v : num($v))) . '</td>'; ?>
      <td><?= (int) $e['no_uniformes'] ?></td><td><?= (int) $e['defectuosas'] ?></td>
      <td><b><?= $e['puntaje'] === null ? 'Incompleta' : num($e['puntaje']) ?></b><br><small><?= h(cva_calidad($e['puntaje'])) ?></small></td><td class="izq" style="padding-left:10px"><?= h(date('Y-m-d H:i', strtotime($e['actualizado']))) ?></td></tr>
    <?php endforeach; ?>
  </table>
  <?php if (count($x['ev']) > $nc): ?><p class="ley">Las cataciones incompletas no se cuentan en el promedio.</p><?php endif; ?>
  <?php endif; ?>

  <div class="pie"><span><?= h(mb_strimwidth($titLote, 0, 38, '...')) ?></span><span>Café &amp; Cacao · Impresión creada en <?= date('Y-m-d H:i') ?></span><span><?= $n + 1 ?>/<?= count($muestras) ?></span></div>
</div>
<?php endforeach; ?>
</div>
<script src="html2pdf.min.js"></script>
<script>
(function () {
  var nombre = <?= json_encode($nombrePdf) ?>, msg = document.getElementById("pdf-msg");
  function bajar() {
    var b = document.getElementById("bajar-pdf"); if (!b || b.disabled) return;
    if (!window.html2pdf) { msg.textContent = "No se pudo cargar el generador de PDF. Usa Imprimir → Guardar como PDF."; return; }
    b.disabled = true; b.textContent = "Generando PDF…"; msg.textContent = "";
    document.body.classList.add("exportando");
    var cont = document.getElementById("hojas");
    html2pdf().set({
      margin: 0, filename: nombre, image: { type: "jpeg", quality: 0.96 },
      html2canvas: { scale: 2, useCORS: true, backgroundColor: "#ffffff" },
      jsPDF: { unit: "mm", format: "a4", orientation: "portrait" },
      pagebreak: { mode: ["css"], before: ".salto", avoid: ["tr", ".graf"] }
    }).from(cont).save().then(function () {
      document.body.classList.remove("exportando"); b.disabled = false; b.textContent = "Descargar PDF";
      msg.textContent = "PDF descargado: " + nombre;
    }).catch(function () {
      document.body.classList.remove("exportando"); b.disabled = false; b.textContent = "Descargar PDF";
      msg.textContent = "No se pudo generar el PDF. Usa Imprimir → Guardar como PDF.";
    });
  }
  var b = document.getElementById("bajar-pdf"); if (b) b.addEventListener("click", bajar);
  <?php if ($pdfAuto): ?>window.addEventListener("load", function () { setTimeout(bajar, 300); });<?php endif; ?>
})();
</script>
<?php if ($imprimir): ?><script>window.addEventListener("load", function () { setTimeout(function () { window.print(); }, 300); });</script><?php endif; ?>
</body>
</html>
