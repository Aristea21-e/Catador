<?php
/* Guarda la evaluación de un catador (se llama sola mientras califica).
   No requiere usuario: el catador se identifica con su nombre y un código de su celular. */
require __DIR__ . '/lib.php';
cva_sin_cache();
header('Content-Type: application/json; charset=utf-8');
function responder($code, $datos) { http_response_code($code); echo json_encode($datos, JSON_UNESCAPED_UNICODE); exit; }
function falla($msg) { responder(400, ['ok' => false, 'error' => $msg]); }

if ($_SERVER['REQUEST_METHOD'] !== 'POST') responder(405, ['ok' => false, 'error' => 'Método no permitido']);
$crudo = (string) file_get_contents('php://input');
if (strlen($crudo) > 20000) falla('Datos demasiado grandes');
$in = json_decode($crudo, true);
if (!is_array($in)) falla('Datos inválidos');

$tareaId = (string) ($in['tarea'] ?? '');
$mesaNum = (string) ($in['mesa'] ?? '');
$catador = (string) ($in['catador'] ?? '');
$nombre = mb_substr(trim((string) ($in['nombre'] ?? '')), 0, 60);
if (!preg_match('/^[a-f0-9]{16,32}$/', $catador)) falla('Código de catador inválido');
if ($nombre === '') falla('Falta el nombre del catador');

// La tarea debe estar activa y la mesa debe existir.
$tarea = null; $mesa = null;
foreach (cva_tareas_activas(cva_leer_tareas()) as $t) if ($t['id'] === $tareaId) $tarea = $t;
if (!$tarea) falla('La tarea ya no está activa');
foreach ($tarea['mesas'] as $m) if ((string) $m['mesa'] === $mesaNum) $mesa = $m;
if (!$mesa) falla('La mesa ya no existe en la tarea');
$iMuestra = (int) ($in['muestra'] ?? 0);
if ($iMuestra < 0 || $iMuestra >= count($mesa['muestras'])) falla('La muestra ya no existe en la mesa');
$nTazas = cva_tazas_de($mesa, $iMuestra);

$ev = $in['ev'] ?? null;
if (!is_array($ev) || !is_array($ev['r'] ?? null) || count($ev['r']) !== 8) falla('Evaluación inválida');
$r = [];
foreach ($ev['r'] as $v) {
    if ($v === null) { $r[] = null; continue; }
    // Ambos formatos: cuartos de punto (1, 1.25, 1.5, 1.75…)
    $v = round((float) $v * 4) / 4;
    if ($v < 1 || $v > cva_escala($tarea)) falla('Calificación fuera de rango');
    $r[] = ($v == floor($v)) ? (int) $v : $v;
}
$tz = array_slice(array_map('intval', is_array($ev['tz'] ?? null) ? $ev['tz'] : []), 0, $nTazas);
while (count($tz) < $nTazas) $tz[] = 0;
foreach ($tz as $t) if ($t < 0 || $t > 2) falla('Estado de taza inválido');
$desc = [];
foreach (['tu', 'fr', 'ar', 'sa', 'pg', 'ac', 'bo', 'fx', 'fc', 'sc', 'ax', 'mc', 'gp'] as $k) {
    $lista = is_array($ev['d'][$k] ?? null) ? $ev['d'][$k] : [];
    // la hoja del formato 1–15 permite marcar todos los que apliquen; gustos predominantes, 2
    $tope = $k === 'gp' ? 2 : ((cva_escala($tarea) === 15 && in_array($k, ['fr', 'ar', 'sa', 'pg', 'bo'], true)) ? 10 : 25); // 1–15: hasta 5 principales + una opción por línea
    if ($k === 'pg' && cva_escala($tarea) === 15) $lista = []; // 1–15: Post gusto solo con gustos predominantes
    $desc[$k] = array_values(array_slice(array_unique(array_map(function ($x) { return mb_substr((string) $x, 0, 40); }, $lista)), 0, $tope));
}
// Notas por criterio (formato 1–15): hasta 10 palabras cada una
$nc = [];
for ($i = 0; $i < 8; $i++) {
    $t = trim((string) ($ev['nc'][$i] ?? ''));
    $w = preg_split('/\s+/u', $t, -1, PREG_SPLIT_NO_EMPTY);
    $nc[] = mb_substr(implode(' ', array_slice($w ?: [], 0, 10)), 0, 120);
}

$completa = !in_array(null, $r, true);
// Solo se guarda la evaluación confirmada por el catador; después ya no se puede cambiar.
if (empty($in['ev']['ok'])) falla('Confirma la evaluación para guardarla');
if (!$completa) falla('Faltan criterios por calificar');
$u = count(array_filter($tz, function ($t) { return $t === 1; }));
$def = count(array_filter($tz, function ($t) { return $t === 2; }));
$registro = [
    'tarea' => $tareaId, 'tipo' => $tarea['tipo'], 'detalle' => $tarea['detalle'],
    'mesa' => $mesaNum, 'muestra' => str_pad((string) ($iMuestra + 1), 3, '0', STR_PAD_LEFT), 'im' => $iMuestra,
    'cafe' => (string) ($mesa['muestras'][$iMuestra] ?? ''),
    'catador' => $catador, 'nombre' => $nombre, 'actualizado' => date('c'),
    'r' => $r, 'tz' => $tz, 'd' => $desc, 'n' => mb_substr(trim((string) ($ev['n'] ?? '')), 0, 300), 'nc' => $nc, 'completa' => $completa,
    'no_uniformes' => $u, 'defectuosas' => $def, 'confirmada' => true,
    'puntaje' => $completa ? cva_puntaje($r, $u, $def, cva_escala($tarea)) : null, 'escala' => cva_escala($tarea),
];
$previa = null;
$esAdmin = cva_es_admin();
cva_con_evaluaciones(function (&$todas) use (&$registro, &$previa, $esAdmin) {
    $k = $registro['tarea'] . '|' . $registro['mesa'] . '|' . $registro['im'] . '|' . $registro['catador'];
    // ya confirmada: no se toca, salvo que el admin la vuelva a catar
    if (!empty($todas[$k]['confirmada']) && !$esAdmin) { $previa = $todas[$k]; return false; }
    $todas[$k] = $registro;
});
if ($previa) responder(200, ['ok' => true, 'ya' => true, 'actualizado' => $previa['actualizado'], 'puntaje' => $previa['puntaje']]);
responder(200, ['ok' => true, 'actualizado' => $registro['actualizado'], 'puntaje' => $registro['puntaje']]);
