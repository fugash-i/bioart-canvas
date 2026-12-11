"""BioArtからダウンロードしたSVGの一部は <ns0:svg xmlns:ns0="..."> のように
名前空間プレフィックスが付いており、ブラウザ/Fabric.jsのSVGパーサーが
中身を正しく解釈できず幅・高さ0の空グループになってしまう。
プレフィックスを剥がしてプレーンな<svg>に正規化する。
"""

import re
from pathlib import Path

SVG_DIR = Path(__file__).parent / "assets" / "svg"

PREFIX_RE = re.compile(r"<([A-Za-z][\w-]*):svg[ >]")


def fix_file(path: Path) -> bool:
    text = path.read_text(encoding="utf-8")
    m = PREFIX_RE.search(text)
    if not m:
        return False
    prefix = m.group(1)
    # 開始/終了タグのプレフィックスを除去 (<ns0:xxx> -> <xxx>, </ns0:xxx> -> </xxx>)
    text = re.sub(rf"</{prefix}:", "</", text)
    text = re.sub(rf"<{prefix}:", "<", text)
    # xmlns:ns0="..." 宣言を削除し、通常のxmlnsが無ければ付与
    text = re.sub(rf'\s*xmlns:{prefix}="[^"]*"', "", text)
    if 'xmlns="http://www.w3.org/2000/svg"' not in text:
        text = text.replace("<svg ", '<svg xmlns="http://www.w3.org/2000/svg" ', 1)
    path.write_text(text, encoding="utf-8")
    return True


def main():
    files = sorted(SVG_DIR.glob("*.svg"))
    fixed = 0
    for f in files:
        if fix_file(f):
            fixed += 1
    print(f"Fixed {fixed} / {len(files)} files")


if __name__ == "__main__":
    main()
