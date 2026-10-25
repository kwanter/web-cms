import { Phone, Search } from "lucide-react";
import Link from "next/link";

/**
 * Header CTA buttons: search entry + contact link.
 *
 * Named header-actions (not "search-overlay") because the search affordance
 * here is a plain link to /pencarian — there is no modal/overlay in this file.
 */
export function HeaderActions() {
  return (
    <div className="site-header__actions">
      <Link
        href="/pencarian"
        aria-label="Cari"
        className="site-header__btn site-header__btn--ghost"
      >
        <Search size={14} strokeWidth={2.5} />
        <span className="btn-label">Cari</span>
      </Link>
      <Link
        href="/hubungi-kami"
        aria-label="Hubungi Kami"
        className="site-header__btn site-header__btn--cta"
      >
        <Phone size={14} strokeWidth={2.5} />
        <span className="btn-label">Hubungi Kami</span>
      </Link>
    </div>
  );
}
