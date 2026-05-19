"use client";

import Link from "next/link";
import { useState } from "react";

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
        <h3>{item.title}</h3>
        {item.description ? <p>{item.description}</p> : null}
      </div>
      {item.meta ? <span>{item.meta}</span> : null}
    </>
  );

  if (!item.href) {
    return <article key={key} className="list-card">{content}</article>;
  }

  if (isExternalHref(item.href)) {
    return <a key={key} href={item.href} target="_blank" rel="noreferrer" className="list-card">{content}</a>;
  }

  return <Link key={key} href={item.href} className="list-card">{content}</Link>;
}

export function HomeTabs({ tabs }: { tabs: TopicTab[] }) {
  const [activeTabId, setActiveTabId] = useState(tabs[0]?.id ?? "");
  const [page, setPage] = useState(0);
  const activeTab = tabs.find((tab) => tab.id === activeTabId) ?? tabs[0];

  if (!activeTab) {
    return <p className="plain-text">Belum ada topik terkini yang dipublikasikan.</p>;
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
      <div className="tabbed-module__tabs" role="tablist" aria-label="Topik terkini">
        {tabs.map((tab) => (
          <button
            key={tab.id}
            type="button"
            role="tab"
            aria-selected={tab.id === activeTab.id}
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

      <div className="card-stack">
        {visibleItems.map((item) => <TopicCard key={`${activeTab.id}-${item.title}-${item.href ?? item.meta ?? "item"}`} activeTabId={activeTab.id} item={item} />)}
      </div>

      {hasPagination ? (
        <nav className="home-topic-pagination" aria-label="Navigasi topik terkini">
          <button
            type="button"
            className="home-topic-pagination__button"
            aria-label="Topik sebelumnya"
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
            aria-label="Topik sesudah"
            disabled={safePage >= totalPages - 1}
            onClick={() => setPage((current) => Math.min(totalPages - 1, current + 1))}
          >
            Sesudah →
          </button>
        </nav>
      ) : null}
    </div>
  );
}
