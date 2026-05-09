<?php

namespace Tests\Concerns;

trait SignsApiRequests
{
    protected function signedGetJson(string $uri, array $headers = [])
    {
        $timestamp = time();
        $method = 'GET';
        $path = '/'.ltrim(parse_url($uri, PHP_URL_PATH) ?: $uri, '/');
        $bodyHash = hash('sha256', '');

        $stringToSign = implode('.', [$timestamp, $method, $path, $bodyHash]);
        $secret = config('app.api_shared_secret', 'testapikey');
        $signature = hash_hmac('sha256', $stringToSign, $secret);

        return $this->get($uri, array_merge($headers, [
            'X-API-Timestamp' => (string) $timestamp,
            'X-API-Signature' => $signature,
            'Accept' => 'application/json',
        ]));
    }

    protected function signedPostJson(string $uri, array $data = [], array $headers = [])
    {
        $timestamp = time();
        $method = 'POST';
        $path = '/'.ltrim(parse_url($uri, PHP_URL_PATH) ?: $uri, '/');
        $bodyContent = json_encode($data);
        $bodyHash = hash('sha256', $bodyContent);

        $stringToSign = implode('.', [$timestamp, $method, $path, $bodyHash]);
        $secret = config('app.api_shared_secret', 'testapikey');
        $signature = hash_hmac('sha256', $stringToSign, $secret);

        return $this->postJson($uri, $data, array_merge($headers, [
            'X-API-Timestamp' => (string) $timestamp,
            'X-API-Signature' => $signature,
        ]));
    }
}
