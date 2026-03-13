import {
  dashboardAudit,
  dashboardMetrics,
  dashboardModules,
  dashboardPublicationBars,
  dashboardQuickActions,
  dashboardReviews,
  dashboardSummary,
  surveyKpis,
} from "@/data/site-content";

export function DashboardScreen() {
  return (
    <div className="dashboard-shell">
      <aside className="dashboard-sidebar">
        <section className="dashboard-brand">
          <div className="dashboard-brand__badge">PN</div>
          <div>
            <p className="dashboard-eyebrow">CMS Peradilan</p>
            <h1>Pengadilan Negeri Tanah Grogot</h1>
          </div>
          <p>
            Kelola berita, layanan publik, statistik perkara, inovasi, dan
            pembaruan situs dari satu dashboard terpusat.
          </p>
        </section>

        <section className="dashboard-panel">
          <p className="dashboard-eyebrow">Navigasi Utama</p>
          <div className="dashboard-nav-list">
            <article className="dashboard-nav-card dashboard-nav-card--active">
              <div>
                <h2>Dashboard</h2>
                <p>Ringkasan performa konten</p>
              </div>
              <span>Live</span>
            </article>
            <article className="dashboard-nav-card">
              <h2>Manajemen Konten</h2>
              <p>Berita, pengumuman, halaman</p>
            </article>
            <article className="dashboard-nav-card">
              <h2>Aplikasi & Inovasi</h2>
              <p>Banner, layanan digital, urutan</p>
            </article>
            <article className="dashboard-nav-card">
              <h2>Data Perkara</h2>
              <p>Statistik, jadwal, integrasi</p>
            </article>
            <article className="dashboard-nav-card">
              <h2>Survei & Audit</h2>
              <p>SKM, IPK, log aktivitas</p>
            </article>
          </div>
        </section>

        <section className="dashboard-panel">
          <div className="dashboard-status">
            <div>
              <h2>Status Publikasi</h2>
              <p>24 item menunggu review</p>
            </div>
            <span className="status-dot" />
          </div>
          <div className="dashboard-status-grid">
            <article>
              <strong>08</strong>
              <span>Draft penting</span>
            </article>
            <article>
              <strong>99%</strong>
              <span>Sinkron RSS</span>
            </article>
          </div>
        </section>
      </aside>

      <main className="dashboard-main">
        <header className="dashboard-topbar">
          <div>
            <p className="dashboard-eyebrow">Dashboard Overview</p>
            <h2>Pusat Kendali Konten & Layanan Publik</h2>
          </div>
          <div className="dashboard-topbar__actions">
            <article className="sync-card">
              <span>Terakhir sinkron</span>
              <strong>{dashboardSummary.lastSync}</strong>
            </article>
            <button type="button" className="button button--primary">
              + Tambah Konten
            </button>
          </div>
        </header>

        <section className="dashboard-grid dashboard-grid--hero">
          <article className="dashboard-panel dashboard-panel--hero">
            <div className="dashboard-hero">
              <div>
                <p className="dashboard-eyebrow">Prioritas Hari Ini</p>
                <h3>
                  Administrasi situs resmi tetap tertata, cepat, dan akuntabel.
                </h3>
              </div>
              <div className="approval-card">
                <span>Approval</span>
                <strong>{dashboardSummary.approvals}</strong>
                <p>perlu ditinjau</p>
              </div>
            </div>

            <div className="dashboard-metric-grid">
              {dashboardMetrics.map((metric) => (
                <article key={metric.label} className="dashboard-metric-card">
                  <span>{metric.label}</span>
                  <strong>{metric.value}</strong>
                  <p>{metric.helper}</p>
                </article>
              ))}
            </div>
          </article>

          <article className="dashboard-panel">
            <div className="dashboard-panel__header">
              <h3>Quick Actions</h3>
              <span className="role-pill">Admin IT</span>
            </div>
            <div className="dashboard-quick-list">
              {dashboardQuickActions.map((item) => (
                <article key={item.title} className="dashboard-action-card">
                  <div>
                    <h4>{item.title}</h4>
                    <p>{item.description}</p>
                  </div>
                  <span>{item.badge}</span>
                </article>
              ))}
            </div>
          </article>
        </section>

        <section className="dashboard-grid">
          <div className="dashboard-column dashboard-column--wide">
            <article className="dashboard-panel">
              <div className="dashboard-panel__header">
                <div>
                  <h3>Kesehatan Publikasi</h3>
                  <p>Distribusi konten 30 hari terakhir</p>
                </div>
                <div className="dashboard-header-pills">
                  <span className="pill pill--soft">30 hari</span>
                  <span className="pill pill--success">Terbit stabil</span>
                </div>
              </div>
              <div className="dashboard-bars">
                {dashboardPublicationBars.map((bar) => (
                  <article key={bar.label} className="dashboard-bars__item">
                    <div
                      className={`dashboard-bars__visual dashboard-bars__visual--${bar.tone}`}
                      style={{ height: `${bar.height}%` }}
                    />
                    <span>{bar.label}</span>
                  </article>
                ))}
              </div>
            </article>

            <div className="dashboard-grid dashboard-grid--nested">
              <article className="dashboard-panel">
                <div className="dashboard-panel__header">
                  <div>
                    <h3>Modul Website</h3>
                    <p>Komponen publik yang dipantau</p>
                  </div>
                </div>
                <div className="dashboard-plain-list">
                  {dashboardModules.map((item) => (
                    <article key={item.title} className="dashboard-inline-card">
                      <span>{item.title}</span>
                      <b>{item.badge}</b>
                    </article>
                  ))}
                </div>
              </article>

              <article className="dashboard-panel">
                <div className="dashboard-panel__header">
                  <div>
                    <h3>Antrian Review</h3>
                    <p>Konten yang menunggu diproses</p>
                  </div>
                </div>
                <div className="dashboard-plain-list">
                  {dashboardReviews.map((item) => (
                    <article key={item.title} className="dashboard-inline-card dashboard-inline-card--stacked">
                      <div>
                        <span>{item.title}</span>
                        <p>{item.description}</p>
                      </div>
                      <b>{item.badge}</b>
                    </article>
                  ))}
                </div>
              </article>
            </div>
          </div>

          <div className="dashboard-column">
            <article className="dashboard-panel">
              <div className="dashboard-panel__header">
                <h3>Survei Kepuasan</h3>
                <span className="pill pill--soft">Q1 2026</span>
              </div>
              <div className="dashboard-survey-grid">
                {surveyKpis.slice(0, 2).map((item) => (
                  <article key={item.label} className="dashboard-metric-card dashboard-metric-card--light">
                    <span>{item.label}</span>
                    <strong>{item.value}</strong>
                    <p>{item.helper}</p>
                  </article>
                ))}
              </div>
              <div className="dashboard-progress">
                <div>
                  <span>Target publikasi hasil survei</span>
                  <strong>98%</strong>
                </div>
                <div className="dashboard-progress__track">
                  <div className="dashboard-progress__bar" />
                </div>
              </div>
            </article>

            <article className="dashboard-panel dashboard-panel--audit">
              <div className="dashboard-panel__header">
                <div>
                  <h3>Audit Trail</h3>
                  <p>Jejak aktivitas terbaru</p>
                </div>
              </div>
              <div className="audit-list">
                {dashboardAudit.map((item, index) => (
                  <article key={item.title} className="audit-list__item">
                    <span className={`audit-list__dot audit-list__dot--${index + 1}`} />
                    <div>
                      <h4>{item.title}</h4>
                      <p>{item.description}</p>
                    </div>
                  </article>
                ))}
              </div>
            </article>
          </div>
        </section>
      </main>
    </div>
  );
}
