<?php
/* Publica la mesa. Solo funciona con la sesión del admin. */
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

$mesa = trim((string) ($in['mesa'] ?? ''));
$muestras = $in['muestras'] ?? null;
if ($mesa === '' || mb_strlen($mesa) > 40) responder(400, ['ok' => false, 'error' => 'Número de mesa inválido']);
if (!is_array($muestras) || count($muestras) < 1 || count($muestras) > CVA_MAX_MUESTRAS)
    responder(400, ['ok' => false, 'error' => 'Debe haber entre 1 y ' . CVA_MAX_MUESTRAS . ' muestras']);
$limpias = [];
foreach ($muestras as $m) $limpias[] = mb_substr(trim((string) $m), 0, 80);

if (!cva_guardar_mesa(['mesa' => $mesa, 'muestras' => $limpias]))
    responder(500, ['ok' => false, 'error' => 'No se pudo guardar en el servidor']);
responder(200, ['ok' => true, 'mesa' => $mesa, 'muestras' => count($limpias)]);
