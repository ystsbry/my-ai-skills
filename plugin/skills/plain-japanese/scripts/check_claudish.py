#!/usr/bin/env python3
"""日本語テキスト・Markdown から Claudish（気取った・回りくどい AI 文体）と
後半の文体ドリフト（Voice Drift）を機械検出するゼロ依存チェッカー。

使い方:
  python3 check_claudish.py path/to/file.md
  python3 check_claudish.py path/to/file.md --style ste
  cat draft.md | python3 check_claudish.py -
"""

from __future__ import annotations

import argparse
import json
import re
import sys
from dataclasses import asdict, dataclass
from pathlib import Path
from typing import Iterable


@dataclass
class Finding:
    line: int
    rule: str
    message: str
    excerpt: str


STYLE_LIMITS = {
    "plain": {
        "max_chars": 90,
        "max_commas": 4,
        "drift_min_chars": 60,
    },
    "ste": {
        "max_chars": 60,
        "max_commas": 3,
        "drift_min_chars": 45,
    },
}

# (rule_id, regex, message)
PATTERN_RULES: list[tuple[str, re.Pattern[str], str]] = [
    (
        "em-dash",
        re.compile(r"(?:——|――|──|—|―)"),
        "ダッシュで文を継いでいます。句点（。）で切るか丸括弧（）にしてください。",
    ),
    (
        "neg-parallel",
        re.compile(
            r"(?:単なる|ただの).{1,35}では(?:なく|ありません)|"
            r"(?:という)?話ではなく[、,]|"
            r"ではなく[、,]むしろ"
        ),
        "否定対比（「単なるXではなくY」）です。最初から肯定文で直接書いてください。",
    ),
    (
        "throat-clearing",
        re.compile(
            r"素晴らしい(?:質問|着眼点|視点|ご指摘|指摘)|"
            r"良い質問ですね|"
            r"結論から(?:言うと|述べると|申し上げると|言えば)|"
            r"(?:本稿|本記事|本節|本セクション|ここ)では.{1,35}(?:見ていき|解説し|考察し|探っていき|整理していき|紐解いて)|"
            r"まず(?:初めに|最初に|は背景から)[、,]?.{0,25}(?:整理|確認|見て|振り返)|"
            r"ここで注目すべき(?:なの)?は|"
            r"特筆すべき(?:なの|点)?は"
        ),
        "前置き・予告・結論の焦らしです。削って1文目に結論を置いてください。",
    ),
    (
        "mannered",
        re.compile(
            r"(?:静かな|不都合な|隠れた)真実|"
            r"(?:回す|回してみる)価値のある(?:ダイヤル|つまみ)|"
            r"重責を担(?:って|う|い)|"
            r"重い仕事をこなして|"
            r"存在価値を稼(?:いで|ぐ)|"
            r"北極星|銀の弾丸|一級市民|ファーストクラスシティズン|"
            r"ハードバウンダリ|プロビナンス|スキャフォールド|ロードベアリング|"
            r"土壌を整え(?:る|て)|足場を(?:組む|組んで|固める)"
        ),
        "気取った比喩または英語比喩の直訳（Mannered prose）です。字義通りの言葉に置き換えてください。",
    ),
    (
        "verbose-ja",
        re.compile(
            r"することが可能(?:です|になります|になる|だ|である|となり)|"
            r"を提供してくれ(?:ます|る)|"
            r"という観点(?:から|において|では)|"
            r"(?:検証|確認|実装|修正|削除|追加|変更|設定|実行|検討|調査|分析|整理|構築|導入)を行(?:う|います|った|いました|って)|"
            r"整合性の担保|可視性の向上|認知負荷の軽減"
        ),
        "冗長な翻訳調・サ変名詞表現です。短い動詞（「〜できる」「検証する」など）で書いてください。",
    ),
    (
        "hedge-loop",
        re.compile(
            r"一概には言えませんが|"
            r"ケースバイケースですが|"
            r"いかがでしたでしょうか|"
            r"(?:つまり|要するに)[、,]言い換え(?:れば|ると)|"
            r"このように[、,].{1,40}重要であることが(?:わかり|分かり)"
        ),
        "空疎な予防線または末尾の言い直しです。具体的な分岐条件にするか削除してください。",
    ),
]

FENCE_RE = re.compile(r"^(\s*)(`{3,}|~{3,})")
IGNORE_START_RE = re.compile(r"<!--\s*plain-japanese-ignore-start\s*-->")
IGNORE_END_RE = re.compile(r"<!--\s*plain-japanese-ignore-end\s*-->")
IGNORE_LINE_RE = re.compile(r"<!--\s*plain-japanese-ignore\s*-->")
TABLE_SEP_RE = re.compile(r"^\s*\|?(?:\s*:?-{3,}:?\s*\|)+\s*:?-{3,}:?\s*\|?\s*$")
HR_RE = re.compile(r"^\s*(?:-\s*){3,}$|^\s*(?:\*\s*){3,}$|^\s*(?:_\s*){3,}$")
HEADING_OR_LIST_RE = re.compile(r"^\s*(?:#{1,6}\s+|[-*+]\s+|\d+[.)]\s+|>\s*)+")
INLINE_CODE_RE = re.compile(r"`+[^`]*`+")
MD_IMAGE_RE = re.compile(r"!\[([^\]]*)\]\([^)]+\)")
MD_LINK_RE = re.compile(r"\[([^\]]+)\]\([^)]+\)")
BARE_URL_RE = re.compile(r"https?://\S+|file://\S+")
HTML_TAG_RE = re.compile(r"<[^>]+>")
BOLD_ITALIC_RE = re.compile(r"(\*\*|__)(.*?)\1")


def clean_inline_markdown(text: str) -> str:
    """コードスパンやURLリンクを中立化して地の文の文字数・表現だけを検査できるようにする。"""
    text = INLINE_CODE_RE.sub("CODE", text)
    text = MD_IMAGE_RE.sub(r"\1", text)
    text = MD_LINK_RE.sub(r"\1", text)
    text = BARE_URL_RE.sub("URL", text)
    text = HTML_TAG_RE.sub("", text)
    text = BOLD_ITALIC_RE.sub(r"\2", text)
    return text.strip()


def iter_prose_segments(lines: list[str]) -> Iterable[tuple[int, str]]:
    """コードブロック・frontmatter・ignore区間を除いた検査対象セグメント (行番号, テキスト) を返す。"""
    in_fence = False
    fence_char = ""
    fence_len = 0
    in_ignore = False
    in_html_comment = False

    start_idx = 0
    if lines and lines[0].strip() == "---":
        for idx in range(1, len(lines)):
            if lines[idx].strip() in ("---", "..."):
                start_idx = idx + 1
                break

    for idx in range(start_idx, len(lines)):
        lineno = idx + 1
        raw = lines[idx]

        if IGNORE_START_RE.search(raw):
            in_ignore = True
            continue
        if IGNORE_END_RE.search(raw):
            in_ignore = False
            continue
        if in_ignore or IGNORE_LINE_RE.search(raw):
            continue

        fence_match = FENCE_RE.match(raw)
        if fence_match:
            marker = fence_match.group(2)
            if not in_fence:
                in_fence = True
                fence_char = marker[0]
                fence_len = len(marker)
                continue
            if marker[0] == fence_char and len(marker) >= fence_len and raw.strip() == marker:
                in_fence = False
                continue
        if in_fence:
            continue

        if in_html_comment:
            if "-->" in raw:
                in_html_comment = False
            continue
        if "<!--" in raw:
            if "-->" not in raw:
                in_html_comment = True
                continue
            raw = re.sub(r"<!--.*?-->", "", raw)

        stripped = raw.strip()
        if not stripped or HR_RE.match(stripped) or TABLE_SEP_RE.match(stripped):
            continue

        # Markdown テーブル行はセル単位に分割して検査する
        if stripped.startswith("|") and stripped.endswith("|"):
            cells = [c.strip() for c in stripped.strip("|").split("|")]
            for cell in cells:
                cleaned = clean_inline_markdown(cell)
                if cleaned:
                    yield lineno, cleaned
            continue

        without_prefix = HEADING_OR_LIST_RE.sub("", raw).strip()
        cleaned = clean_inline_markdown(without_prefix)
        if cleaned:
            yield lineno, cleaned


def split_sentences(text: str) -> list[str]:
    """括弧やカギ括弧のネストを考慮して文単位に分割する。"""
    sentences: list[str] = []
    buf: list[str] = []
    depth = 0
    openers = set("（「『【(")
    closers = set("）」』】)")

    for ch in text:
        buf.append(ch)
        if ch in openers:
            depth += 1
        elif ch in closers and depth > 0:
            depth -= 1
        elif ch in "。！？" and depth == 0:
            s = "".join(buf).strip()
            if s:
                sentences.append(s)
            buf = []

    tail = "".join(buf).strip()
    if tail:
        sentences.append(tail)
    return sentences


def count_outer_commas(text: str) -> int:
    """括弧やカギ括弧の外側にある節区切りの読点数だけを数える。"""
    depth = 0
    count = 0
    openers = set("（「『【(")
    closers = set("）」』】)")
    for ch in text:
        if ch in openers:
            depth += 1
        elif ch in closers and depth > 0:
            depth -= 1
        elif depth == 0 and ch in ("、", "，"):
            count += 1
    return count


def excerpt(text: str, limit: int = 56) -> str:
    text = re.sub(r"\s+", " ", text).strip()
    return text if len(text) <= limit else text[: limit - 1] + "…"


def analyze_text(content: str, style: str = "plain") -> tuple[list[Finding], dict[str, float | int]]:
    limits = STYLE_LIMITS[style]
    lines = content.splitlines()
    findings: list[Finding] = []
    sentence_records: list[tuple[int, str, int]] = []  # (lineno, sentence, issue_count)

    for lineno, segment in iter_prose_segments(lines):
        line_issues = 0
        for rule_id, pattern, msg in PATTERN_RULES:
            for match in pattern.finditer(segment):
                findings.append(
                    Finding(
                        line=lineno,
                        rule=rule_id,
                        message=msg,
                        excerpt=excerpt(match.group(0)),
                    )
                )
                line_issues += 1

        sentences = split_sentences(segment)
        for sent in sentences:
            sent_issues = line_issues
            char_len = len(sent)
            comma_count = count_outer_commas(sent)

            if char_len > limits["max_chars"]:
                findings.append(
                    Finding(
                        line=lineno,
                        rule="sentence-length",
                        message=(
                            f"1文が {char_len} 字あります（{style} 目安: {limits['max_chars']} 字以内）。"
                            "1文1意に分割してください。"
                        ),
                        excerpt=excerpt(sent),
                    )
                )
                sent_issues += 1

            if comma_count >= limits["max_commas"]:
                findings.append(
                    Finding(
                        line=lineno,
                        rule="comma-count",
                        message=(
                            f"1文に読点が {comma_count} 個あります（{style} 上限: {limits['max_commas'] - 1} 個）。"
                            "複数の話題が1文に詰まっています。"
                        ),
                        excerpt=excerpt(sent),
                    )
                )
                sent_issues += 1

            sentence_records.append((lineno, sent, sent_issues))
            line_issues = 0

    # 後半の文体ドリフト（The Voice Drifts Back）検出
    total_sentences = len(sentence_records)
    avg_len = (
        round(sum(len(s) for _, s, _ in sentence_records) / total_sentences, 1)
        if total_sentences
        else 0.0
    )
    first_half_avg = 0.0
    second_half_avg = 0.0

    if total_sentences >= 10:
        mid = total_sentences // 2
        first_half = sentence_records[:mid]
        second_half = sentence_records[mid:]
        first_half_avg = sum(len(s) for _, s, _ in first_half) / len(first_half)
        second_half_avg = sum(len(s) for _, s, _ in second_half) / len(second_half)
        first_issues = sum(c for _, _, c in first_half)
        second_issues = sum(c for _, _, c in second_half)

        length_drifted = (
            first_half_avg > 0
            and second_half_avg >= limits["drift_min_chars"]
            and second_half_avg >= first_half_avg * 1.25
        )
        issue_drifted = second_issues >= 3 and second_issues >= max(first_issues * 2, first_issues + 2)

        if length_drifted or issue_drifted:
            drift_line = second_half[0][0]
            findings.append(
                Finding(
                    line=drift_line,
                    rule="voice-drift",
                    message=(
                        f"後半で文体がドリフトしています（平均文字数: 前半 {first_half_avg:.1f} 字 → "
                        f"後半 {second_half_avg:.1f} 字 / 指摘数: 前半 {first_issues} → 後半 {second_issues}）。"
                        "後半の段落を見直してください。"
                    ),
                    excerpt=excerpt(second_half[0][1]),
                )
            )

    stats: dict[str, float | int] = {
        "sentences": total_sentences,
        "avg_sentence_chars": avg_len,
        "first_half_avg_chars": round(first_half_avg, 1),
        "second_half_avg_chars": round(second_half_avg, 1),
        "findings": len(findings),
    }
    return findings, stats


def main() -> int:
    parser = argparse.ArgumentParser(
        description="日本語テキスト・Markdown から Claudish（気取ったAI文体）を検出します。"
    )
    parser.add_argument(
        "target",
        help="検査するファイルパス（標準入力から読む場合は '-'）",
    )
    parser.add_argument(
        "--style",
        choices=("plain", "ste"),
        default="plain",
        help="検査基準（plain: 通常文書 / ste: 制限技術日本語の厳格基準）",
    )
    parser.add_argument(
        "--json",
        action="store_true",
        help="JSON 形式で出力する",
    )
    parser.add_argument(
        "--no-fail",
        action="store_true",
        help="指摘があっても終了コード 0 で終了する",
    )
    args = parser.parse_args()

    if args.target == "-":
        content = sys.stdin.read()
        label = "<stdin>"
    else:
        path = Path(args.target)
        if not path.is_file():
            print(f"error: ファイルが見つかりません: {path}", file=sys.stderr)
            return 2
        content = path.read_text(encoding="utf-8")
        label = str(path)

    findings, stats = analyze_text(content, style=args.style)

    if args.json:
        print(
            json.dumps(
                {
                    "target": label,
                    "style": args.style,
                    "stats": stats,
                    "findings": [asdict(f) for f in findings],
                },
                ensure_ascii=False,
                indent=2,
            )
        )
    else:
        print(
            f"[check_claudish] {label} (style={args.style}, "
            f"文数={stats['sentences']}, 平均文字数={stats['avg_sentence_chars']}, "
            f"指摘={stats['findings']}件)"
        )
        if not findings:
            print("OK: Claudish パターンは検出されませんでした。")
        else:
            for f in findings:
                print(f"  L{f.line} [{f.rule}] {f.message}")
                print(f"    > {f.excerpt}")

    if findings and not args.no_fail:
        return 1
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
