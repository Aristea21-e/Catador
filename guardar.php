<?php
/* Publica la lista completa de mesas. Solo funciona con la sesión del admin. */
require __DIR__ . '/lib.php';
cva_sin_cache();
header('Content-Type: application/json; charset=utf-8');

function responder($code, $datos) { http_response_code($code); echo json_encode($datos, JSON_UNESCAPED_UNICODE); exit; }

if ($_SERVER['REQUEST_METHOD'] !== 'POST') responder(405, ['ok' => false, 'error' => 'Método no permitido']);
if (!cva_es_admin()) responder(401, ['ok' => false, 'error' => 'La sesión de admin expiró. Vuelve a entrar en /admin.php']);
$token = $_SERVER['HTTP_X_CVA_TOKEN'] ?? '';
if (!hash_equals(cva_token(), $token)) responder(403, ['ok' => false, 'error' => 'Token inválido. Recarga la página.']);

$in = json_decode((string) file_get_contents('php://input'), true);
if (!is_array($in)) responder(400, ['ok' => false, 'error' => 'Datos inválidos']);

$mesas = $in['mesas'] ?? null;
if (!is_array($mesas) || count($mesas) < 1 || count($mesas) > CVA_MAX_MESAS)
    responder(400, ['ok' => false, 'error' => 'Debe haber entre 1 y ' . CVA_MAX_MESAS . ' mesas']);
$limpias = []; $vistas = [];
foreach ($mesas as $m) {
    $num = trim((string) ($m['mesa'] ?? ''));
    $muestras = $m['muestras'] ?? null;
    if ($num === '' || mb_strlen($num) > 40) responder(400, ['ok' => false, 'error' => 'Número de mesa inválido']);
    if (isset($vistas[$num])) responder(400, ['ok' => false, 'error' => "La mesa $num está repetida"]);
    if (!is_array($muestras) || count($muestras) < 1 || count($muestras) > CVA_MAX_MUESTRAS)
        responder(400, ['ok' => false, 'error' => "La mesa $num debe tener entre 1 y " . CVA_MAX_MUESTRAS . ' muestras']);
    $vistas[$num] = true;
    $limpias[] = ['mesa' => $num, 'muestras' => array_map(function ($x) { return mb_substr(trim((string) $x), 0, 80); }, array_values($muestras))];
}

if (!cva_guardar_mesas(['mesas' => $limpias]))
    responder(500, ['ok' => false, 'error' => 'No se pudo guardar en el servidor']);
responder(200, ['ok' => true, 'mesas' => count($limpias)]);
