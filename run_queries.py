"""Run every query in queries.sql against shop.db and save the results.

Output: results/query_results.md (tables) and results/<query name>.csv
"""
import csv
import re
import sqlite3
from pathlib import Path

ROOT = Path(__file__).parent
OUT = ROOT / "results"


def load_queries(path):
    text = path.read_text(encoding="utf-8")
    blocks = re.split(r"^-- name: ", text, flags=re.M)[1:]
    queries = []
    for b in blocks:
        name, rest = b.split("\n", 1)
        q = re.search(r"^-- question: (.*)$", rest, flags=re.M).group(1)
        sql = "\n".join(l for l in rest.splitlines() if not l.startswith("--")).strip()
        queries.append((name.strip(), q.strip(), sql))
    return queries


def main():
    OUT.mkdir(exist_ok=True)
    con = sqlite3.connect(ROOT / "shop.db")
    md = ["# Query results", ""]
    for name, question, sql in load_queries(ROOT / "queries.sql"):
        cur = con.execute(sql)
        cols = [c[0] for c in cur.description]
        rows = cur.fetchall()
        with open(OUT / f"{name}.csv", "w", newline="", encoding="utf-8") as f:
            w = csv.writer(f)
            w.writerow(cols)
            w.writerows(rows)
        md += [f"## {name}", "", question, "",
               "| " + " | ".join(cols) + " |", "|" + "---|" * len(cols)]
        md += ["| " + " | ".join("" if v is None else f"{v:,}" if isinstance(v, (int, float)) else str(v)
                                  for v in r) + " |" for r in rows]
        md += ["", f"{len(rows)} rows", ""]
        print(f"{name}: {len(rows)} rows")
    (OUT / "query_results.md").write_text("\n".join(md), encoding="utf-8")


if __name__ == "__main__":
    main()
