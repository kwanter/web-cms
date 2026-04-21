<?php
/**
 * Custom PHP built-in server configuration.
 * Place this file in the Laravel project root (backend/).
 *
 * Set higher upload limits for video/image uploads during development.
 * These only affect the PHP built-in server (php artisan serve).
 * For Apache/Nginx, configure php.ini or .htaccess instead.
 */
ini_set('upload_max_filesize', '100M');
ini_set('post_max_size', '100M');

$publicPath = __DIR__ . '/public';

$uri = urldecode(
    parse_url($_SERVER['REQUEST_URI'], PHP_URL_PATH) ?? ''
);

$fullPath = $publicPath.$uri;

// Serve static files (including symlinks)
if ($uri !== '/' && file_exists($fullPath)) {
    // Explicitly serve file with proper MIME type
    $mimeType = mime_content_type($fullPath) ?: 'application/octet-stream';
    header('Content-Type: ' . $mimeType);
    header('Content-Length: ' . filesize($fullPath));
    readfile($fullPath);
    exit;
}

$formattedDateTime = date('D M j H:i:s Y');

$requestMethod = $_SERVER['REQUEST_METHOD'];
$remoteAddress = $_SERVER['REMOTE_ADDR'].':'.$_SERVER['REMOTE_PORT'];

file_put_contents('php://stdout', "[$formattedDateTime] $remoteAddress [$requestMethod] URI: $uri\n");

require_once $publicPath.'/index.php';
