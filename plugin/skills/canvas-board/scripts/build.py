#!/usr/bin/env python3
"""キャンバス型ボードを 1 ファイルの HTML に仕上げる。

1. assets/board.css を <!-- BOARD:STYLES:BEGIN --> 〜 END の間に、assets/board.js（部品と描画エンジン）を
   <!-- BOARD:ENGINE:BEGIN --> 〜 END の間に埋め込む
2. dads-html スキルの build.py で、DADS の CSS（トークン・使った部品・document.css）とフォント読み込みを埋め込む
3. ページ内のスクリプトを順につないで `node --check` にかけ、構文の誤りと、部品の名前（UL・T など）の宣言し直しを見つける

マーカーの間は毎回作り直すので、内容を直したら何度でも再実行してよい（冪等）。

使い方:
    python3 build.py <board.html> [-o <出力先>] [--no-webfont]
終了コード: 問題があれば 1。
"""

from __future__ import annotations

import argparse
import importlib.util
import re
import shutil
import subprocess
import sys
import tempfile
from pathlib import Path

sys.dont_write_bytecode = True  # スキルのフォルダに __pycache__ を作らない

SKILL_DIR = Path(__file__).resolve().parent.parent
ASSETS = SKILL_DIR / "assets"
DADS_SKILL = SKILL_DIR.parent / "dads-html"

STYLES_RE = re.compile(r"(<!-- BOARD:STYLES:BEGIN -->)(.*?)(<!-- BOARD:STYLES:END -->)", re.S)
ENGINE_RE = re.compile(r"(<!-- BOARD:ENGINE:BEGIN -->)(.*?)(<!-- BOARD:ENGINE:END -->)", re.S)
SCRIPT_RE = re.compile(r"<script(\s[^>]*)?>(.*?)</script>", re.S | re.I)
COMMENT_RE = re.compile(r"<!--.*?-->", re.S)


def load_dads_build():
    path = DADS_SKILL / "scripts" / "build.py"
    if not path.exists():
        raise SystemExit(f"エラー: dads-html スキルが見つからない（{path}）。canvas-board は dads-html と同じ skills/ に置く。")
    spec = importlib.util.spec_from_file_location("dads_build", path)
    mod = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(mod)
    return mod


def embed_engine(html: str) -> str:
    for rx, name in ((STYLES_RE, "BOARD:STYLES"), (ENGINE_RE, "BOARD:ENGINE")):
        if not rx.search(html):
            raise SystemExit(f"エラー: <!-- {name}:BEGIN --> / <!-- {name}:END --> が見つからない。assets/template.html から写してから再実行する。")
    css = (ASSETS / "board.css").read_text(encoding="utf-8")
    js = (ASSETS / "board.js").read_text(encoding="utf-8")
    if "</script" in js.lower():
        raise SystemExit("エラー: board.js に </script が含まれている")
    html = STYLES_RE.sub(lambda m: m.group(1) + "\n<style>\n" + css.strip() + "\n</style>\n" + m.group(3), html, count=1)
    html = ENGINE_RE.sub(lambda m: m.group(1) + "\n<script>\n" + js.strip() + "\n</script>\n" + m.group(3), html, count=1)
    return html


def check_scripts(html: str, label: str) -> list[str]:
    """インラインのスクリプトを順につないで node --check にかける。問題の一覧を返す。"""
    node = shutil.which("node")
    # コメントを同じ長さの空白に置き換える（位置を変えずに、コメントの中の <script> を数えない）
    masked = COMMENT_RE.sub(lambda m: re.sub(r"[^\n]", " ", m.group(0)), html)
    parts: list[tuple[int, str]] = []  # (HTML での開始行, 本文)
    for m in SCRIPT_RE.finditer(masked):
        attrs = (m.group(1) or "").lower()
        if "src=" in attrs or ("type=" in attrs and "javascript" not in attrs and "module" not in attrs):
            continue
        start_line = masked.count("\n", 0, m.start(2)) + 1
        parts.append((start_line, html[m.start(2):m.end(2)]))
    problems: list[str] = []
    content = [p for p in parts if "renderBoard(" in p[1] and "const BoardEngine" not in p[1]]
    if not content:
        problems.append("内容のスクリプトに renderBoard({...}) の呼び出しが無い")
    if not node:
        print("注意: node が無いので JS の構文は検査していない（ブラウザのコンソールか audit.py で確かめる）")
        return problems
    # 1 つのファイルにつなぎ、行の対応を覚えておく
    lines_map: list[tuple[int, int, int]] = []  # (連結ファイルでの開始行, 行数, HTML での開始行)
    buf, cur = [], 1
    for start, body in parts:
        n = body.count("\n") + 1
        lines_map.append((cur, n, start))
        buf.append(body)
        cur += n
    with tempfile.NamedTemporaryFile("w", suffix=".js", delete=False, encoding="utf-8") as f:
        f.write("\n".join(buf))
        tmp = f.name
    try:
        r = subprocess.run([node, "--check", tmp], capture_output=True, text=True)
    finally:
        Path(tmp).unlink(missing_ok=True)
    if r.returncode != 0:
        err = r.stderr.strip()
        m = re.search(re.escape(tmp) + r":(\d+)", err)
        where = ""
        if m:
            ln = int(m.group(1))
            for cstart, n, hstart in lines_map:
                if cstart <= ln < cstart + n:
                    where = f"{label}:{hstart + ln - cstart} 行目付近: "
                    break
        msg = next((l for l in err.splitlines() if "Error" in l), err.splitlines()[-1] if err else "構文エラー")
        hint = ""
        if "already been declared" in msg:
            hint = "（部品の名前と同じ名前を宣言している。references/data-format.md の「予約されている名前」を見て、別の名前にする）"
        problems.append(f"{where}JS の構文エラー: {msg}{hint}")
    return problems


def main() -> int:
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("html", type=Path)
    ap.add_argument("-o", "--output", type=Path, help="出力先（省略時は入力を上書き）")
    ap.add_argument("--no-webfont", action="store_true", help="Google Fonts を読み込まない（完全オフライン）")
    args = ap.parse_args()

    dads = load_dads_build()
    html = args.html.read_text(encoding="utf-8")
    html = embed_engine(html)
    html, components, unknown = dads.build(html, webfont=not args.no_webfont)
    dest = args.output or args.html
    dest.write_text(html, encoding="utf-8")

    print(f"書き出し: {dest}（{dest.stat().st_size / 1024:.0f} KB）")
    print(f"埋め込んだ DADS の部品: {', '.join(components) or '(なし)'}")
    status = 0
    if unknown:
        print("エラー: 同梱していない dads- クラス（スタイルが当たらない）:", file=sys.stderr)
        for cls in unknown:
            print(f"  - {cls}", file=sys.stderr)
        status = 1
    problems = check_scripts(html, dest.name)
    for p in problems:
        print(f"エラー: {p}", file=sys.stderr)
    if problems:
        status = 1
    else:
        print("JS の構文: OK")
    return status


if __name__ == "__main__":
    raise SystemExit(main())
