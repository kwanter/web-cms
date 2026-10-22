# Web CMS — Pengadilan Negeri Tanah Grogot

Glossary for the court's public website and its headless CMS. Terms below are the
canonical names used across backend payloads, frontend view models, and conversation.

## Language

### Homepage payload

**Homepage Payload**:
The single composed response the public homepage renders from. Built from sections.
_Avoid_: home data, homepage blob.

**Section**:
One independently meaningful slice of the Homepage Payload (Hero, Topic Tabs, Statistics,
Gallery, Sidebar, Integrations, Surveys, Maklumat Cards). Sections are the unit of change
and of testing on both ends of the wire.
_Avoid_: block, widget area, module (for this).

**Hero**:
The homepage masthead: title, tagline, image, and its Quick Links.

**Quick Links**:
Curated external/public applications surfaced in the Hero and innovation banner strip.
_Avoid_: apps, shortcuts.

**Topic Tabs**:
The latest-posts switcher (Berita, Pengumuman, Relaas) on the homepage.

**Statistics**:
Case statistic aggregates for the active case period, shown as highlights, chart, and
grouped-by-type views. Excludes traffic criminal cases on the homepage by policy.
_Avoid_: stats widget.

**Gallery**:
The public photo/video showcase items previewed on the homepage.

**Sidebar**:
The stacked column beside the homepage content.

**Sidebar Slide**:
One card in the Sidebar: an office panel, Surveys summary, Ucapan, or Prestasi listing.

### Personnel

**Personnel Profile**:
A court employee publicly presented as a Role Model or Agen Perubahan, distinct from the existing profile page content.
_Avoid_: employee biography, profile page

**Role Model**:
A court employee recognized for exemplary integrity and professional conduct.
_Avoid_: model pegawai

**Agen Perubahan**:
A court employee who leads and encourages organizational change.
_Avoid_: change-maker profile

**Integrations**:
Externally synced content: RSS feed items, YouTube videos, SIPP hearing schedules, plus
each integration's run health.

**Surveys**:
The court's service-quality surveys (IKM/SKP/SPKP-class) with scores and respondent
demographics. Rendered as a summary card in the Sidebar.
_Avoid_: poll, kuesioner.

**Ucapan**:
Congratulation/greeting posts (ucapan selamat) from the court.
_Avoid_: pengumuman (that is a different post category — announcements).

**Maklumat Cards**:
The service-transparency statement cards (maklumat pelayanan) linked from the homepage.

## Editor

**Editor Block**:
A top-level node in the TipTap post/page editor document (paragraph, heading,
image, table, list, blockquote, embed). The unit of selection, deletion,
duplication, and repositioning in the admin editor.
_Avoid_: block (unqualified), section, widget, node (in user-facing copy).
Distinct from **Section**, which is a Homepage Payload slice only.

**Attachment-Eligible File**:
A non-image Media Library file offered for insertion as an attachment,
including PDF documents.
_Avoid_: document (unqualified), berkas lampiran, pickable file.
