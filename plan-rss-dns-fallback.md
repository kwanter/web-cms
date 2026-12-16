# RSS DNS fallback

## Incident and scope

On 16 December 2026 the hourly RSS job failed to resolve
`rss.pt-yogyakarta.go.id`. Only RSS reads from that HTTPS host on port
443 may use the operator-supplied fallback. Keep the original URL, TLS
verification, redirect ban and address validation. Other integrations
must retain their existing DNS policy.

## One delivery and verification step

- Reproduce an empty DNS lookup through `RssSyncService::sync` with an
  unresolvable test hostname and a fake HTTP response.
- Pass the RSS fallback to `SafeOutboundUrl::fetchOptions`. Prefer DNS.
  Reject non-public IPs, malformed values and mismatched origins.
- Check the cURL pin, stored article and rejection cases. Run the backend
  suite, Pint and PHPStan before committing.

## Operations

Set `RSS_DNS_FALLBACK_IPS` to comma-separated public IPv4 addresses
verified against the feed provider's current A records. Check HTTPS
with the original hostname for each IP. Refresh Laravel's configuration
cache. Run `php artisan integrations:sync-rss` and compare the public
RSS results with each upstream feed. Local DNS timeouts can still delay
the job. Remove the variable and rebuild the cache to disable fallback.
