import Link from "next/link";

import type { DetailItem, ListItem, StatItem } from "@/lib/cms-types";

export function isExternalHref(href: string) {
  return href.startsWith("http://") || href.startsWith("https://");
}

type ScreenIntroProps = {
  breadcrumb: string;
  /** Structured trail for screens whose middle crumbs are real destinations
   * (e.g. article → category listing). Wins over `breadcrumb` when present. */
  crumbs?: { label: string; href?: string }[];
  title: string;
  description?: string;
};

export function ScreenIntro({ breadcrumb, crumbs, title, description }: ScreenIntroProps) {
  const items = crumbs ?? [{ label: breadcrumb }];
  return (
    <section className="shell-inner screen-intro">
      <nav className="screen-intro__breadcrumb" aria-label="Breadcrumb">
        <ol>
          <li>
            <Link href="/">Beranda</Link>
          </li>
          {items.map((crumb, i) => {
            const isLast = i === items.length - 1;
            return (
              <li key={`${crumb.label}-${i}`} aria-current={isLast ? "page" : undefined}>
                {!isLast && crumb.href ? (
                  <Link href={crumb.href}>{crumb.label}</Link>
                ) : (
                  crumb.label
                )}
              </li>
            );
          })}
        </ol>
      </nav>
      <h1>{title}</h1>
      {description ? <p className="screen-intro__description">{description}</p> : null}
    </section>
  );
}

export function SurfaceCard({
  title,
  children,
  compact,
  emphasis,
  action,
}: {
  title?: string;
  children: React.ReactNode;
  compact?: boolean;
  emphasis?: boolean;
  /** "See all" link rendered beside the title. */
  action?: { href: string; label: string };
}) {
  const heading = title ? (
    <h2 className={emphasis ? "surface__title surface__title--primary" : "surface__title"}>
      {title}
    </h2>
  ) : null;

  return (
    <section className={compact ? "surface surface--compact" : "surface"}>
      {/* Only cards with an action get the header wrapper, so every other
          card keeps its original DOM and spacing. */}
      {action ? (
        <div className="surface__head">
          {heading}
          <Link href={action.href} className="surface__more">
            {action.label}
            <span aria-hidden="true"> →</span>
          </Link>
        </div>
      ) : (
        heading
      )}
      {children}
    </section>
  );
}

export function MetaList({ items }: { items: DetailItem[] }) {
  return (
    <dl className="meta-list">
      {items.map((item) => (
        <div key={item.label}>
          <dt>{item.label}</dt>
          <dd>{item.value}</dd>
        </div>
      ))}
    </dl>
  );
}

export function StatGrid({ items }: { items: StatItem[] }) {
  return (
    <div className="stat-grid">
      {items.map((item) => (
        <article key={item.label} className="stat-card">
          <p>{item.label}</p>
          <strong>{item.value}</strong>
          <span>{item.helper}</span>
        </article>
      ))}
    </div>
  );
}

export function CardWrapper({
  href,
  children,
  className,
}: {
  href?: string;
  children: React.ReactNode;
  className: string;
}) {
  if (!href) {
    return <article className={className}>{children}</article>;
  }

  if (isExternalHref(href)) {
    return (
      <a href={href} target="_blank" rel="noopener noreferrer" className={className}>
        {children}
        <span className="sr-only">(terbuka di tab baru)</span>
      </a>
    );
  }

  return (
    <Link href={href} className={className}>
      {children}
    </Link>
  );
}

export function LinkList({
  items,
  variant = "stack",
}: {
  items: ListItem[];
  variant?: "stack" | "grid" | "editorial";
}) {
  if (variant === "editorial") {
    return (
      <div className="listing-grid">
        {items.map((item) => (
          <CardWrapper
            key={`${item.title}-${item.href ?? item.meta ?? "item"}`}
            href={item.href}
            className={`listing-card ${item.href ? "lift-on-hover" : ""}`}
          >
            <div className="listing-card__thumb">
              <svg className="listing-card__thumb-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5">
                <rect x="3" y="3" width="18" height="18" rx="3" />
                <circle cx="8.5" cy="8.5" r="1.5" />
                <polyline points="21,15 16,10 5,21" />
              </svg>
            </div>
            <div className="listing-card__body">
              {item.badge ? <span className="listing-card__badge">{item.badge}</span> : null}
              <h3 className="listing-card__title">{item.title}</h3>
              {item.description ? <p className="listing-card__desc">{item.description}</p> : null}
              {item.meta ? <span className="listing-card__meta">{item.meta}</span> : null}
            </div>
          </CardWrapper>
        ))}
      </div>
    );
  }

  return (
    <div className={variant === "grid" ? "card-grid" : "card-stack"}>
      {items.map((item) => (
        <CardWrapper
          key={`${item.title}-${item.href ?? item.meta ?? "item"}`}
          href={item.href}
          className={`list-card ${item.href ? "lift-on-hover" : ""}`}
        >
          <div>
            <h3>{item.title}</h3>
            {item.description ? <p>{item.description}</p> : null}
          </div>
          {item.meta ? <span>{item.meta}</span> : null}
          {item.badge ? <b>{item.badge}</b> : null}
        </CardWrapper>
      ))}
    </div>
  );
}

export function SidebarStack({ title, items }: { title: string; items: ListItem[] }) {
  return (
    <SurfaceCard title={title} compact>
      <div className="card-stack">
        {items.map((item) => (
          <CardWrapper
            key={`${item.title}-${item.href ?? item.meta ?? "mini"}`}
            href={item.href}
            className={`mini-card ${item.href ? "lift-on-hover" : ""}`}
          >
            <h3>{item.title}</h3>
            {item.description ? <p>{item.description}</p> : null}
            {item.meta ? <span>{item.meta}</span> : null}
          </CardWrapper>
        ))}
      </div>
    </SurfaceCard>
  );
}
