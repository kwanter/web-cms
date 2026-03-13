"use client";

import Link from "next/link";
import { useState } from "react";

import type { TopicTab } from "@/lib/cms-types";

function isExternalHref(href: string) {
  return href.startsWith("http://") || href.startsWith("https://");
}

export function HomeTabs({ tabs }: { tabs: TopicTab[] }) {
  const [activeTabId, setActiveTabId] = useState(tabs[0]?.id ?? "");
  const activeTab = tabs.find((tab) => tab.id === activeTabId) ?? tabs[0];

  if (!activeTab) {
    return <p className="plain-text">Belum ada topik terkini yang dipublikasikan.</p>;
  }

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
            onClick={() => setActiveTabId(tab.id)}
          >
            {tab.label}
          </button>
        ))}
      </div>

      <div className="card-stack">
        {activeTab.items.map((item) => {
          const key = `${activeTab.id}-${item.title}-${item.href ?? item.meta ?? "item"}`;

          if (!item.href) {
            return (
              <article key={key} className="list-card">
                <div>
                  <h3>{item.title}</h3>
                  {item.description ? <p>{item.description}</p> : null}
                </div>
                {item.meta ? <span>{item.meta}</span> : null}
              </article>
            );
          }

          if (isExternalHref(item.href)) {
            return (
              <a key={key} href={item.href} target="_blank" rel="noreferrer" className="list-card">
                <div>
                  <h3>{item.title}</h3>
                  {item.description ? <p>{item.description}</p> : null}
                </div>
                {item.meta ? <span>{item.meta}</span> : null}
              </a>
            );
          }

          return (
            <Link key={key} href={item.href} className="list-card">
              <div>
                <h3>{item.title}</h3>
                {item.description ? <p>{item.description}</p> : null}
              </div>
              {item.meta ? <span>{item.meta}</span> : null}
            </Link>
          );
        })}
      </div>
    </div>
  );
}
