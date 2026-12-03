#!/usr/bin/env python3
"""ボードの画像を data URI で埋め込んだ 1 ファイルの HTML を書き出す。

captures/ を一緒に渡せない所（Notion の HTML プレビュー、チャットへの添付など）で見る用。
SHOT('…') で使っている画像を読み、<!-- BOARD:IMAGES --> の位置に window.BOARD_IMAGES として入れる。
PNG は可逆の WebP に変えて入れる（見た目は変わらず、大きさは 3 分の 1 ほど）。変換には Pillow か cwebp を使い、
どちらも無ければ元の形式のまま入れる。埋め込んだ画像には「原寸で開く」のリンクを出さない（data URI は新しいタブで開けない）。

使い方:
    python3 make_standalone.py <board.html> [-o <出力.html>] [--keep-format]
既定の出力先は <board の名前>-standalone.html（同じフォルダ）。元の HTML は変えない。
"""

from __future__ import annotations

import argparse
import base64
import io
import json
import re
import shutil
import subprocess
import sys
import tempfile
from pathlib import Path

sys.dont_write_bytecode = True

MARKER = "<!-- BOARD:IMAGES -->"
MIME = {".png": "image/png", ".jpg": "image/jpeg", ".jpeg": "image/jpeg", ".webp": "image/webp", ".gif": "image/gif"}


def to_webp(path: Path) -> bytes | None:
    try:
        from PIL import Image  # type: ignore
        buf = io.BytesIO()
        Image.open(path).save(buf, "WEBP", lossless=True, method=6)
        return buf.getvalue()
    except ImportError:
        pass
    cwebp = shutil.which("cwebp")
    if cwebp:
        with tempfile.TemporaryDirectory() as d:
            out = Path(d) / "x.webp"
            r = subprocess.run([cwebp, "-quiet", "-lossless", "-z", "9", str(path), "-o", str(out)], capture_output=True)
            if r.returncode == 0 and out.exists():
                return out.read_bytes()
    return None


def main() -> int:
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("html", type=Path)
    ap.add_argument("-o", "--output", type=Path)
    ap.add_argument("--keep-format", action="store_true", help="WebP に変えず、元の形式のまま入れる")
    args = ap.parse_args()

    src = args.html
    html = src.read_text(encoding="utf-8")
    if html.count(MARKER) != 1:
        print(f"エラー: {MARKER} が 1 つだけある必要がある（テンプレートの </body> の前から写す）", file=sys.stderr)
        return 1
    if "const BoardEngine" not in html:
        print("エラー: エンジンが埋め込まれていない。先に build.py を実行する", file=sys.stderr)
        return 1
    m = re.search(r"imageDir\s*:\s*['\"]([^'\"]+)['\"]", html)
    image_dir = src.parent / (m.group(1) if m else "captures")
    files = sorted(set(re.findall(r"SHOT\(\s*['\"`]([^'\"`$]+)['\"`]", html)))
    data, before, after, missing, fallback = {}, 0, 0, [], False
    for f in files:
        p = image_dir / f
        if not p.exists():
            missing.append(str(p))
            continue
        raw = p.read_bytes()
        before += len(raw)
        body, mime = raw, MIME.get(p.suffix.lower(), "application/octet-stream")
        if not args.keep_format and p.suffix.lower() in (".png", ".jpg", ".jpeg"):
            w = to_webp(p) if p.suffix.lower() == ".png" else None
            if w is not None and len(w) < len(raw):
                body, mime = w, "image/webp"
            elif w is None and p.suffix.lower() == ".png":
                fallback = True
        after += len(body)
        data[f] = f"data:{mime};base64," + base64.b64encode(body).decode("ascii")
    script = MARKER + "\n<script>window.BOARD_IMAGES = " + json.dumps(data).replace("</", "<\\/") + ";</script>"
    out = args.output or src.with_name(f"{src.stem}-standalone.html")
    out.write_text(html.replace(MARKER, script), encoding="utf-8")
    print(f"書き出し: {out}（{out.stat().st_size / 1024 / 1024:.1f} MB）")
    print(f"画像: {len(data)} 枚、{before / 1024:.0f} KB → {after / 1024:.0f} KB")
    if fallback:
        print("注意: Pillow も cwebp も無いので、PNG のまま入れた（pip install pillow で小さくなる）")
    for p in missing:
        print(f"エラー: 画像が無い: {p}", file=sys.stderr)
    return 1 if missing else 0


if __name__ == "__main__":
    raise SystemExit(main())
