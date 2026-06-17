#!/usr/bin/env python3
"""Pre-bake data/data.parquet into the static JSON bundle the frontend loads.
Run locally whenever the parquet changes: `python3 scripts/build_data.py`."""
import duckdb, json, os

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
OUT = os.path.join(ROOT, "public", "data")
PARQUET = os.path.join(ROOT, "data", "data.parquet")
os.makedirs(OUT, exist_ok=True)

CAT = {"spatial statistics": 0, "spatial econometrics": 1}
SUB = {"application": 1, "computational": 2, "theoretical": 3}

rows = duckdb.connect().execute(f"""
    SELECT "Title"        AS title,
           "Year"         AS year,
           "Source title" AS journal,
           CASE WHEN "Authors" IS NULL OR lower("Authors") = 'nan' THEN '' ELSE "Authors" END AS authors,
           COALESCE("Cited by", 0) AS cited,
           CASE WHEN DOI IS NULL OR lower(DOI) = 'nan' THEN '' ELSE DOI END AS doi,
           spatial_classification  AS cat,
           COALESCE(subcategory_classification, '') AS sub
    FROM '{PARQUET}'
    WHERE spatial_classification IN ('spatial statistics', 'spatial econometrics')
      AND "Year" IS NOT NULL
    ORDER BY "Year", "Title"
""").fetchall()

if not rows:
    raise SystemExit("No rows matched the spatial filter — check the parquet schema/columns.")

names, name_to_id = [], {}
def jid(n):
    n = n or "Unknown"
    if n not in name_to_id:
        name_to_id[n] = len(names); names.append(n)
    return name_to_id[n]

year, journal, cat, sub, cited, title, authors, doi = ([] for _ in range(8))
for t, y, j, a, c, d, k, s in rows:
    title.append(t or ""); year.append(int(y)); journal.append(jid(j))
    authors.append(a); cited.append(int(c)); doi.append(d)
    cat.append(CAT[k]); sub.append(SUB.get((s or "").strip(), 0))

books = {"year": year, "journal": journal, "cat": cat, "sub": sub,
         "cited": cited, "title": title, "authors": authors, "doi": doi}

with open(os.path.join(OUT, "books.json"), "w", encoding="utf-8") as f:
    json.dump(books, f, ensure_ascii=False, separators=(",", ":"))
with open(os.path.join(OUT, "journals.json"), "w", encoding="utf-8") as f:
    json.dump({"names": names}, f, ensure_ascii=False, separators=(",", ":"))
with open(os.path.join(OUT, "meta.json"), "w", encoding="utf-8") as f:
    json.dump({"minYear": min(year), "maxYear": max(year), "count": len(year),
               "booksPerShelf": 20, "shelvesPerBookcase": 5}, f)

print(f"books={len(year)} journals={len(names)} years={min(year)}-{max(year)}")
