<?php

declare(strict_types=1);

namespace App\Services\Updater\V2;

/**
 * The two supported cPanel deployment layouts.
 *
 * Split-domain: backend lives at `/home/CPANEL_USER/web-cms/backend`, served
 * from its own domain/subdomain; in-tree `public/storage` is the public media
 * root and is preserved across version swaps.
 *
 * Public-html: the whole application lives under one `public_html`; the backend
 * is at `public_html/src` and the public media root is the external
 * `public_html/storage`, which is preserved in place and never moved.
 */
enum LayoutType: string
{
    case SplitDomain = 'split_domain';
    case PublicHtml = 'public_html';
}
