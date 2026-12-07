<?php
declare(strict_types=1);

ini_set('display_errors', '0');
ini_set('log_errors', '1');

$host = getenv('DB_HOST') ?: '127.0.0.1';
$db = getenv('DB_NAME') ?: '';
$user = getenv('DB_USER') ?: '';
$pass = getenv('DB_PASSWORD') ?: '';
$charset = 'utf8mb4';

if ($db === '' || $user === '' || $pass === '') {
    error_log('Database configuration is incomplete. Set DB_NAME, DB_USER, and DB_PASSWORD.');
    http_response_code(500);
    echo json_encode(
        ['status' => 'error', 'message' => '伺服器資料庫設定錯誤'],
        JSON_UNESCAPED_UNICODE
    );
    exit;
}

$dsn = "mysql:host={$host};dbname={$db};charset={$charset}";
$options = [
    PDO::ATTR_ERRMODE => PDO::ERRMODE_EXCEPTION,
    PDO::ATTR_DEFAULT_FETCH_MODE => PDO::FETCH_ASSOC,
    PDO::ATTR_EMULATE_PREPARES => false,
];

try {
    $pdo = new PDO($dsn, $user, $pass, $options);
} catch (PDOException $e) {
    error_log('Database connection failed: ' . $e->getMessage());
    http_response_code(500);
    echo json_encode(
        ['status' => 'error', 'message' => '資料庫暫時無法使用'],
        JSON_UNESCAPED_UNICODE
    );
    exit;
}
