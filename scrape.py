"""NIH BioArt Source (bioart.niaid.nih.gov) から画像とメタデータを一括取得するスクリプト。

各エントリの詳細ページ (https://bioart.niaid.nih.gov/bioart/{id}) には
"filemapping" というJSONが埋め込まれており、そこから代表カラーのSVGファイルIDが取れる。
実ファイルは https://bioart.niaid.nih.gov/api/bioarts/{id}/files/{fileId} から直接ダウンロード可能。

利用規約: BioArtの素材は Public Domain または CC-BY で「あらゆる用途に無料」。
"""

import json
import re
import time
from concurrent.futures import ThreadPoolExecutor, as_completed
from pathlib import Path

import requests

from fix_svg_namespace import fix_file

BASE = "https://bioart.niaid.nih.gov"
ROOT = Path(__file__).parent
SVG_DIR = ROOT / "assets" / "svg"
PNG_DIR = ROOT / "assets" / "png"
META_PATH = ROOT / "assets" / "metadata.json"

SVG_DIR.mkdir(parents=True, exist_ok=True)
PNG_DIR.mkdir(parents=True, exist_ok=True)

TITLE_RE = re.compile(r'<h4 class="MuiTypography-root MuiTypography-h4[^"]*">([^<]*)</h4>')
LICENSE_RE = re.compile(r'Licensing:\s*<a[^>]*>([^<]*)</a>')
CATEGORY_RE = re.compile(r'Category:</h6><h6[^>]*>([^<]*)</h6>')


def extract_filemapping(html: str):
    """filemapping はNext.jsのflightデータ内にエスケープされたJSON文字列として
    埋め込まれている(例: \\"filemapping\\":{\\"2465\\":{...}})ため、
    正規表現ではなく波括弧の対応を数えて取り出す。"""
    idx = html.find("filemapping")
    if idx == -1:
        return None
    brace_start = html.find("{", idx)
    if brace_start == -1:
        return None
    depth = 0
    i = brace_start
    while i < len(html):
        if html[i] == "{":
            depth += 1
        elif html[i] == "}":
            depth -= 1
            if depth == 0:
                break
        i += 1
    else:
        return None
    raw = html[brace_start : i + 1].replace('\\"', '"')
    try:
        return json.loads(raw)
    except json.JSONDecodeError:
        return None

session = requests.Session()
session.headers.update({"User-Agent": "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) bioart-canvas-scraper"})


def fetch_entry(bioart_id: int):
    url = f"{BASE}/bioart/{bioart_id}"
    try:
        resp = session.get(url, timeout=20)
    except requests.RequestException:
        return None
    if resp.status_code != 200:
        return None
    html = resp.text

    title_m = TITLE_RE.search(html)
    if not title_m:
        return None
    title = title_m.group(1).strip()

    filemapping = extract_filemapping(html)
    if not filemapping:
        return None

    # 代表カラー(最初のrepresentation)のSVGを採用。無ければPNGにフォールバック
    # (Brush/Swatch系の一部はAI形式しか無く、その場合はブラウザで使えないので諦める)
    file_id = None
    file_type = None
    for rep in filemapping.values():
        if "SVG" in rep:
            file_id, file_type = rep["SVG"], "svg"
            break
    if file_id is None:
        for rep in filemapping.values():
            if "PNG" in rep:
                file_id, file_type = rep["PNG"], "png"
                break
    if file_id is None:
        return None

    license_m = LICENSE_RE.search(html)
    category_m = CATEGORY_RE.search(html)

    return {
        "id": bioart_id,
        "title": title,
        "license": license_m.group(1).strip() if license_m else None,
        "category": category_m.group(1).strip() if category_m else None,
        "file_id": file_id,
        "type": file_type,
        "color_variants": len(filemapping),
    }


def download_asset(entry):
    ext = entry["type"]  # "svg" or "png"
    out_dir = SVG_DIR if ext == "svg" else PNG_DIR
    out_path = out_dir / f"{entry['id']}.{ext}"
    if out_path.exists():
        entry["file"] = out_path.name
        return entry
    url = f"{BASE}/api/bioarts/{entry['id']}/files/{entry['file_id']}"
    try:
        resp = session.get(url, timeout=20)
    except requests.RequestException:
        return None
    if resp.status_code != 200:
        return None
    if ext == "svg" and not (resp.content.startswith(b"<?xml") or b"<svg" in resp.content[:200]):
        return None
    out_path.write_bytes(resp.content)
    if ext == "svg":
        fix_file(out_path)  # 名前空間プレフィックス付きSVGを正規化
    entry["file"] = out_path.name
    return entry


def main(id_start=1, id_end=760, workers=6):
    ids = range(id_start, id_end + 1)
    entries = []
    print(f"Scanning bioart ids {id_start}-{id_end} ...")
    with ThreadPoolExecutor(max_workers=workers) as ex:
        futures = {ex.submit(fetch_entry, i): i for i in ids}
        for fut in as_completed(futures):
            entry = fut.result()
            if entry:
                entries.append(entry)
            if len(entries) % 50 == 0 and entry:
                print(f"  found {len(entries)} entries so far...")

    print(f"Found {len(entries)} valid entries. Downloading assets...")
    downloaded = []
    with ThreadPoolExecutor(max_workers=workers) as ex:
        futures = {ex.submit(download_asset, e): e for e in entries}
        for fut in as_completed(futures):
            result = fut.result()
            if result:
                downloaded.append(result)
            if len(downloaded) % 50 == 0:
                print(f"  downloaded {len(downloaded)} / {len(entries)}")

    downloaded.sort(key=lambda e: e["id"])
    META_PATH.write_text(json.dumps(downloaded, ensure_ascii=False, indent=2))
    n_svg = sum(1 for e in downloaded if e["type"] == "svg")
    n_png = len(downloaded) - n_svg
    print(f"Done. {len(downloaded)} assets saved ({n_svg} svg in {SVG_DIR}, {n_png} png in {PNG_DIR}), metadata at {META_PATH}")


if __name__ == "__main__":
    main()
