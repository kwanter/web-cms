# RSS DNS fallback

## Incident and scope

On 16 December 2026 the hourly RSS job failed to resolve
`rss.pt-yogyakarta.go.id`. On 17 December, the next source also failed.
Only RSS reads from the three configured HTTPS hosts on port 443 may use
the operator-supplied fallback. Keep the original URL, TLS
verification, redirect ban and address validation. Other integrations
must retain their existing DNS policy.

## One delivery and verification step

- Reproduce an empty DNS lookup through `RssSyncService::sync` with an
  unresolvable test hostname and a fake HTTP response.
- Pass the RSS fallback to `SafeOutboundUrl::fetchOptions`. Prefer DNS.
  Reject non-public IPs, malformed values and mismatched origins.
- Check the cURL pin, stored article and rejection cases. Run the backend
  suite, Pint and PHPStan before committing.

## Per-source isolation

Test a failed source followed by a healthy source through the same batch.
Record each result separately, invalidate public caches after successful
writes, then rethrow the first failure so monitoring still reports it.

## Operations

Set each variable independently to a comma-separated list of public
IPv4 addresses from the corresponding host's current A records.

- `RSS_DNS_FALLBACK_IPS` for `rss.pt-yogyakarta.go.id`
- `RSS_BADILUM_DNS_FALLBACK_IPS` for `badilum.mahkamahagung.go.id`
- `RSS_PT_SAMARINDA_DNS_FALLBACK_IPS` for `pt-samarinda.go.id`

Check HTTPS with the original hostname for each IP. Refresh Laravel's
configuration cache. Run `php artisan integrations:sync-rss` and compare
the public RSS results with each upstream feed. Local DNS timeouts can still
delay the job. Remove the variable and rebuild the cache to disable
fallback for that host.
