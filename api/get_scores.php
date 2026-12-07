<?php
declare(strict_types=1);

header('Content-Type: application/json; charset=utf-8');

if (($_SERVER['REQUEST_METHOD'] ?? '') !== 'GET') {
    http_response_code(405);
    header('Allow: GET');
    echo json_encode(['status' => 'error', 'message' => '不支援的請求方式'], JSON_UNESCAPED_UNICODE);
    exit;
}

require __DIR__ . '/db.php';

try {
    $stmt = $pdo->query(
        'SELECT player_name, score, level, created_at
         FROM leaderboard
         ORDER BY score DESC
         LIMIT 10'
    );
    echo json_encode($stmt->fetchAll(), JSON_UNESCAPED_UNICODE | JSON_INVALID_UTF8_SUBSTITUTE);
} catch (Throwable $e) {
    error_log('Leaderboard read failed: ' . $e->getMessage());
    http_response_code(500);
    echo json_encode(['status' => 'error', 'message' => '排行榜暫時無法使用'], JSON_UNESCAPED_UNICODE);
}
