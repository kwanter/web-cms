"use client";

import Link from "next/link";
import { useRef, useState, type KeyboardEvent } from "react";

import { categoryRoute } from "@/lib/cms-mappers/shared";

import type { ListItem, TopicTab } from "@/lib/cms-types";

const ITEMS_PER_PAGE = 3;

function isExternalHref(href: string) {
  return href.startsWith("http://") || href.startsWith("https://");
}

function TopicCard({ activeTabId, item }: { activeTabId: string; item: ListItem }) {
  const key = `${activeTabId}-${item.title}-${item.href ?? item.meta ?? "item"}`;
  const content = (
    <>
      <div>
        <h3>{item.title.replaceAll("\u00a0", " ")}</h3>
        {item.description ? <p>{item.description}</p> : null}
      </div>
      {item.meta ? <span>{item.meta}</span> : null}
    </>
  );

  if (!item.href) {
    return <article key={key} className="list-card">{content}</article>;
  }

  if (isExternalHref(item.href)) {
    return <a key={key} href={item.href} target="_blank" rel="noopener noreferrer" className="list-card">{content}</a>;
  }

  return <Link key={key} href={item.href} className="list-card">{content}</Link>;
}

export function HomeTabs({ tabs }: { tabs: TopicTab[] }) {
  const [activeTabId, setActiveTabId] = useState(tabs[0]?.id ?? "");
  const [page, setPage] = useState(0);
  const activeTab = tabs.find((tab) => tab.id === activeTabId) ?? tabs[0];
  const tabRefs = useRef<(HTMLButtonElement | null)[]>([]);
  const activeIndex = Math.max(0, tabs.findIndex((t) => t.id === activeTab?.id));

  function handleTablistKeyDown(e: KeyboardEvent<HTMLDivElement>) {
    if (!tabs.length || !["ArrowLeft", "ArrowRight", "Home", "End"].includes(e.key)) return;
    e.preventDefault();
    let next = activeIndex;
    if (e.key === "ArrowRight") next = (activeIndex + 1) % tabs.length;
    else if (e.key === "ArrowLeft") next = (activeIndex - 1 + tabs.length) % tabs.length;
    else if (e.key === "Home") next = 0;
    else if (e.key === "End") next = tabs.length - 1;
    const target = tabs[next];
    if (!target) return;
    setActiveTabId(target.id);
    setPage(0);
    tabRefs.current[next]?.focus();
  }

  if (!activeTab) {
    return <p className="plain-text">Belum ada kegiatan, relaas, atau artikel yang dipublikasikan.</p>;
  }

  const totalPages = Math.max(1, Math.ceil(activeTab.items.length / ITEMS_PER_PAGE));
  const safePage = Math.min(page, totalPages - 1);
  const visibleItems = activeTab.items.slice(
    safePage * ITEMS_PER_PAGE,
    safePage * ITEMS_PER_PAGE + ITEMS_PER_PAGE,
  );
  const hasPagination = activeTab.items.length > ITEMS_PER_PAGE;

  return (
    <div className="tabbed-module">
      <div className="tabbed-module__tabs" role="tablist" aria-label="Kegiatan, Relaas, dan Artikel" onKeyDown={handleTablistKeyDown}>
        {tabs.map((tab, i) => (
          <button
            key={tab.id}
            ref={(el) => { tabRefs.current[i] = el; }}
            type="button"
            role="tab"
            id={`home-tab-${tab.id}`}
            aria-selected={tab.id === activeTab.id}
            aria-controls="home-tabpanel"
            tabIndex={tab.id === activeTab.id ? 0 : -1}
            className={tab.id === activeTab.id ? "tab-chip tab-chip--active" : "tab-chip"}
            onClick={() => {
              setActiveTabId(tab.id);
              setPage(0);
            }}
          >
            {tab.label}
          </button>
        ))}
      </div>

      <div
        className="card-stack"
        role="tabpanel"
        id="home-tabpanel"
        aria-labelledby={`home-tab-${activeTab.id}`}
      >
        {visibleItems.map((item) => <TopicCard key={`${activeTab.id}-${item.title}-${item.href ?? item.meta ?? "item"}`} activeTabId={activeTab.id} item={item} />)}
      </div>

      {hasPagination ? (
        <nav className="home-topic-pagination" aria-label="Navigasi kegiatan, relaas, dan artikel">
          <button
            type="button"
            className="home-topic-pagination__button"
            aria-label="Item sebelumnya"
            disabled={safePage === 0}
            onClick={() => setPage((current) => Math.max(0, current - 1))}
          >
            ← Sebelumnya
          </button>
          <span className="home-topic-pagination__status" aria-live="polite">
            Halaman {safePage + 1} dari {totalPages}
          </span>
          <button
            type="button"
            className="home-topic-pagination__button"
            aria-label="Item berikutnya"
            disabled={safePage >= totalPages - 1}
            onClick={() => setPage((current) => Math.min(totalPages - 1, current + 1))}
          >
            Berikutnya →
          </button>
        </nav>
      ) : null}

      <Link href={categoryRoute(activeTab.id)} className="surface__more tabbed-module__more">
        Lihat semua {activeTab.label.toLowerCase()}
        <span aria-hidden="true"> →</span>
      </Link>
    </div>
  );
}
