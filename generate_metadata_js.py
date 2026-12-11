"""assets/metadata.json を assets/metadata.js (window.BIOART_ASSETS = [...]) に変換する。
file://で開いても fetch のCORS制限に引っかからないよう、<script>タグ読み込みにするため。
"""

import json
from pathlib import Path

ROOT = Path(__file__).parent
metadata = json.loads((ROOT / "assets" / "metadata.json").read_text())

out = "window.BIOART_ASSETS = " + json.dumps(metadata, ensure_ascii=False) + ";\n"
(ROOT / "assets" / "metadata.js").write_text(out)
print(f"wrote {len(metadata)} entries to assets/metadata.js")
