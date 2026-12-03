#!/usr/bin/env python3
"""ボードをヘッドレス Chrome で開いて、配置の問題を調べ、スクリーンショットを撮る。

?audit を付けて開くと、エンジンが全部のボードを順に配置して次を調べ、結果を JSON で書き出す。それを読んで表示する。
  エラー  カード・見出しの重なり / ER 図の箱の重なり / カードや詳細カードの中身のはみ出し /
          読めない画像 / 存在しないカード・ER 図・列の参照 / JS のエラー
  警告    線どうしの交差 / 線がほかのカードの上を通る / 境界の線にかかるカード /
          目印の行き先がそのボードに無い / 画像の外や端にかかる目印
続けて、ボードごと・見出しのある節ごとにスクリーンショットを撮る（--no-shots で省く）。

使い方:
    python3 audit.py <board.html> [--out <フォルダ>] [--size 1600x1000] [--no-shots] [--views-only]
                     [--chrome <実行ファイル>] [--libs <共有ライブラリのフォルダ>]
終了コード: エラーがあれば 1、Chrome が動かなければ 2、それ以外は 0。
"""

from __future__ import annotations

import argparse
import glob
import json
import os
import re
import shutil
import subprocess
import sys
import tempfile
from pathlib import Path

sys.dont_write_bytecode = True


def find_chrome(explicit: str | None) -> str | None:
    if explicit:
        return explicit
    env = os.environ.get("CHROME_BIN")
    if env:
        return env
    for name in ("chromium", "chromium-browser", "google-chrome", "google-chrome-stable", "chrome", "chrome-headless-shell"):
        p = shutil.which(name)
        if p:
            return p
    home = Path.home()
    pats = [
        str(home / ".cache/ms-playwright/chromium_headless_shell-*/chrome-headless-shell-linux64/chrome-headless-shell"),
        str(home / ".cache/ms-playwright/chromium-*/chrome-linux*/chrome"),
        str(home / "Library/Caches/ms-playwright/chromium_headless_shell-*/chrome-headless-shell-mac*/chrome-headless-shell"),
        "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
    ]
    for pat in pats:
        hits = sorted(glob.glob(pat))
        if hits:
            return hits[-1]
    return None


def run_chrome(chrome: str, libs: str | None, url: str, extra: list[str], size: str, timeout: int) -> subprocess.CompletedProcess:
    args = [chrome]
    if "headless-shell" not in Path(chrome).name:
        args.append("--headless=new")
    args += ["--no-sandbox", "--disable-gpu", "--hide-scrollbars", "--allow-file-access-from-files",
             "--virtual-time-budget=20000", f"--window-size={size.replace('x', ',')}"] + extra + [url]
    env = dict(os.environ)
    if libs:
        env["LD_LIBRARY_PATH"] = libs + (":" + env["LD_LIBRARY_PATH"] if env.get("LD_LIBRARY_PATH") else "")
    return subprocess.run(args, capture_output=True, text=True, timeout=timeout, env=env)


def chrome_failed(r: subprocess.CompletedProcess) -> str | None:
    err = r.stderr or ""
    m = re.search(r"error while loading shared libraries: (\S+)", err)
    if m:
        return (f"Chrome の起動に共有ライブラリ {m.group(1).rstrip(':')} が足りない。展開済みのライブラリのフォルダがあれば --libs で渡す"
                f"（探し方: find / -name {m.group(1).rstrip(':')} 2>/dev/null）。無ければ目視確認は省き、ユーザーにブラウザで開いてもらう。")
    if r.returncode != 0 and not r.stdout:
        return "Chrome が動かなかった: " + (err.strip().splitlines() or ["(出力なし)"])[-1]
    return None


def find_libs(lib: str) -> str | None:
    """足りない共有ライブラリを、ホームの下に展開済みのフォルダ（Playwright 用に .pw-libs へ展開したものなど）から探す。"""
    home = Path.home()
    for depth in range(1, 6):
        for d in sorted(glob.glob(str(home / ("*/" * depth) / ".pw-libs/usr/lib/*-linux-gnu"))):
            if (Path(d) / lib).exists():
                return d
    return None


def main() -> int:
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("html", type=Path)
    ap.add_argument("--out", type=Path, help="スクリーンショットの保存先（省略時は一時フォルダ）")
    ap.add_argument("--size", default="1600x1000", help="ウィンドウの大きさ（既定 1600x1000）")
    ap.add_argument("--no-shots", action="store_true", help="スクリーンショットを撮らない")
    ap.add_argument("--views-only", action="store_true", help="ボードごとの 1 枚だけ撮る（節ごとに撮らない）")
    ap.add_argument("--chrome", help="Chrome / Chromium / chrome-headless-shell の実行ファイル")
    ap.add_argument("--libs", default=os.environ.get("CANVAS_BOARD_LIBS"), help="Chrome に足りない共有ライブラリのフォルダ（LD_LIBRARY_PATH に足す）")
    ap.add_argument("--timeout", type=int, default=120)
    args = ap.parse_args()

    path = args.html.resolve()
    if not path.exists():
        print(f"エラー: {path} が無い", file=sys.stderr)
        return 2
    chrome = find_chrome(args.chrome)
    if not chrome:
        print("Chrome / Chromium が見つからない。--chrome で渡すか、目視確認を省いてユーザーにブラウザで開いてもらう。", file=sys.stderr)
        return 2
    url = path.as_uri()

    # 1. 監査
    r = run_chrome(chrome, args.libs, url + "?audit=1", ["--dump-dom"], args.size, args.timeout)
    lack = re.search(r"error while loading shared libraries: ([^:\s]+)", r.stderr or "")
    if lack and not args.libs:
        found = find_libs(lack.group(1))
        if found:
            print(f"注意: Chrome に足りない {lack.group(1)} を {found} から補った（次からは --libs か環境変数 CANVAS_BOARD_LIBS で渡せる）")
            args.libs = found
            r = run_chrome(chrome, args.libs, url + "?audit=1", ["--dump-dom"], args.size, args.timeout)
    msg = chrome_failed(r)
    if msg:
        print(msg, file=sys.stderr)
        return 2
    m = re.search(r'<script type="application/json" id="board-audit">(.*?)</script>', r.stdout, re.S)
    if not m:
        print("エラー: 監査の結果が出なかった（エンジンが動いていない。build.py を実行したか、内容のスクリプトにエラーが無いかを見る）", file=sys.stderr)
        return 1
    rep = json.loads(m.group(1))

    print(f"監査: {path.name}")
    for v in rep.get("views", []):
        print(f"  ボード {v['id']}: {v['w']:.0f} × {v['h']:.0f} px、カード {v['cards']} 枚、目印の線 {v['wires']} 本、関係の線 {v['links']} 本、線の交差 {v.get('crossings', 0)} か所")
    imgs = rep.get("images", {})
    if imgs:
        bad = [f for f, sz in imgs.items() if not sz]
        print(f"  画像: {len(imgs)} 枚" + (f"（読めない {len(bad)} 枚）" if bad else ""))
    if not rep.get("fonts"):
        print("  注意: Web フォント（Noto Sans JP）が読み込めないまま測った（オフライン？）。ブラウザでは文字幅が変わり、カードの高さがずれることがある")
    errors, warnings = rep.get("errors", []), rep.get("warnings", [])
    for e in errors:
        print(f"エラー {e}")
    for w in warnings:
        print(f"警告 {w}")
    print(f"\n結果: エラー {len(errors)} 件 / 警告 {len(warnings)} 件")

    # 2. スクリーンショット
    if not args.no_shots:
        out = args.out or Path(tempfile.mkdtemp(prefix="canvas-board-"))
        out.mkdir(parents=True, exist_ok=True)
        multi = len(rep.get("views", [])) > 1
        targets = []
        for v in rep.get("views", []):
            targets.append((v["id"], f"{v['id']}.png"))
            if not args.views_only:
                for sec in v.get("sections", []):
                    targets.append((f"{v['id']}/{sec}" if multi else sec, f"{v['id']}--{sec}.png"))
        shots = []
        for frag, name in targets:
            dest = out / re.sub(r"[^\w.-]+", "_", name)
            rr = run_chrome(chrome, args.libs, f"{url}#{frag}", [f"--screenshot={dest}"], args.size, args.timeout)
            if dest.exists():
                shots.append(dest)
            else:
                print(f"注意: {frag} のスクリーンショットが撮れなかった: {(rr.stderr or '').strip().splitlines()[-1:]}", file=sys.stderr)
        if shots:
            print("\nスクリーンショット（Read で開いて目で確かめる）:")
            for p in shots:
                print(f"  {p}")
    return 1 if errors else 0


if __name__ == "__main__":
    raise SystemExit(main())
