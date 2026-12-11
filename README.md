# BioArt Canvas

[NIH BioArt Source](https://bioart.niaid.nih.gov/) の科学イラスト素材を自由に配置してプレゼン用スライド・図を作るローカルツール。Canva風にドラッグ&ドロップで素材を並べ、テキストを添えてPNG書き出しできる。

> 操作方法の詳細は Obsidian Vault `個人開発/manuals/bioart-canvas.md` を参照。

## 使い方（開発者向け・要点）

1. 初回のみ素材を取得する（既に取得済みなら不要）:
   ```
   python3 scrape.py
   python3 generate_metadata_js.py
   ```
2. `index.html` をブラウザで開く（インターネット接続が必要 — Fabric.js / JSZipをCDNから読み込む）
3. 左サイドバーで素材を検索し、キャンバスへドラッグ&ドロップ（またはクリック）
4. 拡大縮小・回転・重なり順変更、テキスト追加、背景色変更が可能
5. 上部の「保存」でプロジェクトをJSONとして保存、「読込」で再開
6. 「PNG書き出し」で現在のスライドをPNG（複数スライドがある場合はZIP）として書き出し

作業内容はブラウザのlocalStorageに自動保存されるが、ブラウザのデータを消すと消えるため、区切りの良いところで「保存」を使うこと。

## 素材について

- 取得元: https://bioart.niaid.nih.gov/
- ライセンス: Public Domain または CC-BY（用途を問わず無料。詳細は `assets/metadata.json` の `license` フィールド、および[BioArt利用規約](https://bioart.niaid.nih.gov/faqs)を参照）
- `scrape.py` は各素材の代表カラー1色分を取得する。SVGが無い素材はPNGにフォールバックする（`assets/svg/` / `assets/png/`）
