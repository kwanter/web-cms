#!/usr/bin/env python3
"""Export a Laravel SQLite database to a MySQL 8 import file.

Usage:
    python3 ops/scripts/export-sqlite-to-mysql.py \
        --source /tmp/cms-seed.sqlite --output cms-export.sql \
        --skip users

Defaults resolve relative to the repo root (the script's grandparent).
"""

import argparse
import os
import sqlite3
import sys

# SQLite stores every varchar as "varchar" with no length. Recover the real
# MySQL lengths from the Laravel migrations that override the 255 default.
# Keep this map in sync when migrations add/change string columns.
LENGTH_OVERRIDES = {
    ("audit_logs", "ip_address"): 45,
    ("visitor_events", "ip_address"): 45,
    ("sessions", "ip_address"): 45,
    ("personal_access_tokens", "token"): 64,
    ("media_files", "disk"): 20,
    ("posts", "excerpt"): 500,
    ("posts", "seo_description"): 500,
    ("rss_items", "guid"): 500,
    ("rss_items", "link_url"): 500,
}

# Laravel enum columns: SQLite stores them as VARCHAR; recover the MySQL
# ENUM(...) definition from the migrations. Unknown enum columns fall back
# to VARCHAR(255) (permissive, keeps the export loadable).
ENUM_VALUES = {
    ("users", "role"): ["admin_it", "staff_humas"],
    ("visitor_stats", "type"): ["daily", "weekly", "monthly", "yearly", "total"],
    ("case_statistics", "case_type"): ["pidana", "perdata"],
    ("applications", "category"): ["mahkamah_agung", "pn", "layanan", "inovasi_internal"],
    ("applications", "location"): ["homepage", "sidebar"],
    ("posts", "post_type"): ["post", "page"],
    ("posts", "type_category"): [
        "berita", "pengumuman", "artikel", "liputan", "kegiatan",
        "prestasi", "ucapan", "relaas", "maklumat", "lelang",
    ],
    ("posts", "status"): ["draft", "scheduled", "published"],
    ("menus", "target"): ["_self", "_blank"],
    ("menus", "menu_location"): ["header", "footer"],
    ("menus", "link_type"): ["post", "page", "route", "external"],
    ("gallery_items", "media_type"): ["image", "video_upload", "youtube_embed"],
    ("surveys", "survey_type"): ["skm", "ipk", "spkp"],
}

# SQLite stores decimals as NUMERIC with no precision. Recover the real
# MySQL precision from the migrations.
DECIMAL_OVERRIDES = {
    ("surveys", "score"): "DECIMAL(5,2)",
}

NUMERIC_TYPES = {"BIGINT", "TINYINT(1)", "DECIMAL(10,2)", "DECIMAL(5,2)"}


def mysql_type(table, column, sqlite_type):
    t = (sqlite_type or "").upper()
    if (table, column) in ENUM_VALUES:
        return "ENUM('" + "', '".join(ENUM_VALUES[(table, column)]) + "')"
    if t == "INTEGER":
        return "BIGINT"
    if t == "TINYINT(1)":
        return "TINYINT(1)"
    if t == "VARCHAR":
        return f"VARCHAR({LENGTH_OVERRIDES.get((table, column), 255)})"
    if t == "TEXT":
        return "LONGTEXT"
    if t == "DATETIME":
        return "DATETIME"
    if t == "DATE":
        return "DATE"
    if t == "NUMERIC":
        return DECIMAL_OVERRIDES.get((table, column), "DECIMAL(10,2)")
    return t


def format_default(dflt, mysql_type):
    d = dflt.strip()
    if d.upper() == "CURRENT_TIMESTAMP":
        return "CURRENT_TIMESTAMP"
    if mysql_type in NUMERIC_TYPES and d.startswith("'") and d.endswith("'"):
        return d[1:-1]
    return d


def quote(value):
    if value is None:
        return "NULL"
    if isinstance(value, (int, float)):
        return str(value)
    if isinstance(value, bytes):
        return "0x" + value.hex()
    return "'" + str(value).replace("\\", "\\\\").replace("'", "''") + "'"


def export(source, output, skip_tables):
    db = sqlite3.connect(source)
    tables = [
        row[0]
        for row in db.execute(
            "SELECT name FROM sqlite_master "
            "WHERE type='table' AND name NOT LIKE 'sqlite_%' ORDER BY name"
        )
        if row[0] not in skip_tables
    ]

    lines = [
        "-- PN Tanah Grogot CMS — Database Export",
        "-- Target: MySQL 8.0+",
        "-- Import via phpMyAdmin > Import > Choose File",
        "-- Includes schema + indexes + defaults + seed data",
        "",
        "SET FOREIGN_KEY_CHECKS = 0;",
        "SET SQL_MODE = '';",
        "",
    ]

    for table in tables:
        cols = [
            (row[1], row[2], row[3], row[4], row[5])
            for row in db.execute(f'PRAGMA table_info("{table}")')
        ]
        pks = sorted((c for c in cols if c[4] > 0), key=lambda c: c[4])

        body = []
        for name, typ, notnull, dflt, pk in cols:
            mt = mysql_type(table, name, typ)
            if len(pks) == 1 and pk == 1 and mt == "BIGINT":
                body.append(f"  `{name}` {mt} NOT NULL AUTO_INCREMENT")
            else:
                nn = "NOT NULL" if notnull else "NULL"
                d = f" DEFAULT {format_default(dflt, mt)}" if dflt is not None else ""
                body.append(f"  `{name}` {mt} {nn}{d}")

        for _, name, unique, origin, _ in db.execute(f'PRAGMA index_list("{table}")'):
            if origin == "pk":
                continue
            idx_cols = [
                row[2]
                for row in sorted(
                    db.execute(f'PRAGMA index_info("{name}")'),
                    key=lambda r: r[0],
                )
            ]
            prefix = "UNIQUE KEY" if unique else "INDEX"
            body.append(f'  {prefix} `{name}` (`{"`, `".join(idx_cols)}`)')

        for fk in db.execute(f'PRAGMA foreign_key_list("{table}")'):
            _, _, ref_table, from_col, to_col, on_update, on_delete, _ = fk
            constraint = f'CONSTRAINT `fk_{table}_{from_col}` FOREIGN KEY (`{from_col}`) REFERENCES `{ref_table}` (`{to_col}`)'
            if on_delete and on_delete != "NO ACTION":
                constraint += f" ON DELETE {on_delete}"
            if on_update and on_update != "NO ACTION":
                constraint += f" ON UPDATE {on_update}"
            body.append(f"  {constraint}")

        if pks:
            body.append(f"  PRIMARY KEY (`{'`, `'.join(c[0] for c in pks)}`)")

        lines += [
            "-- ------------------------------------------------------------",
            f"-- Table: {table}",
            "-- ------------------------------------------------------------",
            f"DROP TABLE IF EXISTS `{table}`;",
            f"CREATE TABLE `{table}` (",
            ",\n".join(body),
            ") ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;",
            "",
        ]

        col_list = ", ".join(f"`{c[0]}`" for c in cols)
        for row in db.execute(f'SELECT * FROM "{table}"'):
            lines.append(
                f"INSERT INTO `{table}` ({col_list}) VALUES "
                f"({', '.join(quote(v) for v in row)});"
            )
        if list(db.execute(f'SELECT 1 FROM "{table}" LIMIT 1')):
            lines.append("")

    lines += ["SET FOREIGN_KEY_CHECKS = 1;", ""]

    content = "\n".join(lines) + "\n"
    with open(output, "w") as f:
        f.write(content)

    return len(tables)


def main():
    repo_root = os.path.abspath(os.path.join(os.path.dirname(__file__), "..", ".."))
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument(
        "--source",
        default=os.path.join(repo_root, "backend", "database", "database.sqlite"),
        help="SQLite database path",
    )
    parser.add_argument(
        "--output",
        default=os.path.join(repo_root, "cms-export.sql"),
        help="Output SQL file path",
    )
    parser.add_argument(
        "--skip",
        action="append",
        default=[],
        metavar="TABLE",
        help="Table to omit (repeatable, e.g. --skip users for scrubbed exports)",
    )
    args = parser.parse_args()

    if not os.path.exists(args.source):
        print(f"Source not found: {args.source}", file=sys.stderr)
        sys.exit(1)

    count = export(args.source, args.output, args.skip)
    print(f"Exported {count} tables to {args.output} ({os.path.getsize(args.output)} bytes)")


if __name__ == "__main__":
    main()
