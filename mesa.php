<?php
/* Entrega las mesas publicadas como JavaScript. index.html lo carga antes de config.js. */
require __DIR__ . '/lib.php';
cva_sin_cache();
header('Content-Type: application/javascript; charset=utf-8');

$flags = JSON_UNESCAPED_UNICODE | JSON_HEX_TAG | JSON_HEX_AMP | JSON_HEX_APOS | JSON_HEX_QUOT;
echo 'var CVA_CONFIG = ' . json_encode(cva_leer_mesas(), $flags) . ";\n";
echo 'var CVA_ADMIN = ' . (cva_es_admin() ? json_encode(['token' => cva_token()], $flags) : 'null') . ";\n";
