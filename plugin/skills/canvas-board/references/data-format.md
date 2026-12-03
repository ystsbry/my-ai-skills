# ボードの書き方（内容のスクリプト）

テンプレートの `<script>// ===== 内容 =====` の中に、カードの配列を書いて `renderBoard({...})` を 1 回呼ぶ。描画（配置・線・ER 図・詳細カード・移動と拡大）はエンジンが行うので、ここでは座標計算や DOM 操作を書かない。

目次

1. 全体の形
2. カード
3. 部品（予約されている名前）
4. キャプチャと目印
5. 節（section）の種類
6. カード同士の線（links）
7. ER 図（ers）
8. ボードの切り替えと URL

---

## 1. 全体の形

```js
const CARDS = [ /* 2. カード */ ];

renderBoard({
  groups: {                  // カードの左の帯の色と、バーの凡例。関係の深いカードどうしを同じ色にする
    list:   { label: '配車予約管理（一覧）', color: 'var(--color-primitive-green-800)' },
    detail: { label: '予約詳細',             color: 'var(--color-key-900)' },
  },
  legend: [['var(--color-neutral-solid-gray-536)', '変更なし']],  // 凡例に足す行（任意）
  markLabel: 'キャプチャの目印（直す所）と、関わる API への線',   // 目印の凡例の文言（任意）
  cards: CARDS,
  ers: { /* 7. ER 図 */ },
  erTags: { AREA: ['エリア', 'green'], PI: ['個人情報', 'red'], W: ['書く', 'orange'] }, // ER 図の列に付ける札（任意。色は blue・green・red・orange・purple・cyan・gray）
  links: [ /* 6. カード同士の線 */ ],
  imageDir: 'captures',      // キャプチャの置き場所（既定 captures）
  views: [ /* 8. ボード。1 枚なら views の代わりに rows だけ書いてもよい */ ],
});
```

色は DADS のトークンだけを使う。帯の色に向くもの（白地で見分けやすい濃さ）:

| 用途の例 | トークン |
|---|---|
| 青系 | `var(--color-key-900)`・`var(--color-primitive-blue-900)`・`var(--color-primitive-cyan-900)` |
| 緑系 | `var(--color-primitive-green-800)`・`var(--color-primitive-lime-500)`（黄緑） |
| 赤・紫系 | `var(--color-primitive-magenta-800)`・`var(--color-primitive-purple-800)` |
| 橙・注意 | `var(--color-primitive-orange-800)`・`var(--color-semantic-warning-orange-2)` |
| 灰（共通・変更なし） | `var(--color-neutral-solid-gray-536)`・`var(--color-neutral-solid-gray-800)` |

赤（`--color-semantic-error-1`）はキャプチャの目印と線が使うので、帯には使わない。グループは 8 色くらいまで。それ以上は凡例で見分けられない。

## 2. カード

```js
{ id: 'A5',                          // 必須。ボード全体で一意。線・節・URL から参照する
  group: 'detail',                   // 帯の色（groups のキー）。edge: 'var(--…)' で直接指定もできる
  tag: 'A5 API',                     // 見出しの上の小さな札（等幅）
  badge: CHIP('変更', 'orange'),      // 札の横のチップ（任意）
  title: '予約詳細 API',              // 見出し（h3）
  path: 'GET /v2/admin/reservations/:id', // ファイル・パス・エンドポイント（等幅・灰色）
  rec: '案 A',                        // 「推奨」の箱（任意。決めることのカードで使う）
  sum: UL(['範囲外は 404 にする']),     // カードに常に出す中身。開かなくても要点が分かるように書く
  detail: T(['項目', '今', '変更後'], [...]), // 押すと右に出る詳細カードの中身。無ければ押せないカードになる
  w: 600,                            // 幅（省略時は列・節の幅）
  detailW: 880,                      // 詳細カードの幅（省略時は 720。カードが 900px 以上なら 880）
  companion: 'ER_A5',                // 連れ。columns の companion 列か cards の格子で隣・下に置く（ER 図のキーかカード id）
  after: 'A7',                       // columns で、線の来ないカードを、このカードのすぐ下に置く
  view: 'S3', viewLabel: 'この画面のボード（ER 図つき）を開く', // 別のボードへのリンク（任意）
  wireLabel: 'S3',                   // 目印の線の端に書く名前（省略時は id）
  c4: 'container', tech: 'Lambda・Hono', // C4 の要素にするとき（5. の free を参照）
}
```

- **sum は「開かなくても読める」ように書く。** 見出しと 1〜3 行の要点。詳細（表・コード・根拠）は detail へ。
- 参照は具体的な名前に ID を添える：「予約詳細 API（A5）」。ID だけ（「A5 で」）にしない。
- 同じカードを複数のボード（views）に出してよい。1 枚のボードに同じカードを 2 回は出せない。

## 3. 部品（予約されている名前）

エンジンが次の名前を宣言している。**内容のスクリプトで同じ名前を宣言しない**（`const T = …` などは build.py が構文エラーとして止める）。自分の補助関数には別の名前（`ROW_`・`mkX` など）を付ける。

| 名前 | 使い方 | 出るもの |
|---|---|---|
| `UL(items, 間隔)` | `UL(['a', 'b'])` | 箇条書き（dads-list）。間隔は 4/8/12 |
| `OL(items)` | `OL(['手順1', '手順2'])` | 番号付き |
| `DL(pairs, 点)` | `DL([['期待', '…'], ['結果', '…']])` | 説明リスト |
| `T(head, rows, opt)` | `T(['#', '直す所'], [['1', '…']])` | 表。1 列目は行見出し（`{ rowHeader: false }` で普通のセル）。横に動かせる枠に入る |
| `CHIP(文言, 色, 形)` | `CHIP('変更', 'orange')` | チップ。色は gray・blue・light-blue・cyan・green・lime・yellow・orange・red・magenta・purple |
| `H(レベル, 大きさ, 文言)` | `H(4, 18, '読み方')` | 見出し。大きさは 16/18/20/24/28/32。カードの中は h4・18 |
| `P(html)`・`NOTE(html)` | | 段落・灰色の補足 |
| `PANEL(html)` | | 灰色の囲み |
| `INFO(題, html)` | `INFO('必要な権限', DL(...))` | 枠付きの小さな箱 |
| `REC(html, 題)` | | 「推奨」の箱（カードの rec でも出る） |
| `OPTS(items)` | `OPTS([['A', '…'], ['B', '…']])` | 決めることの案（「案 A」の説明リスト） |
| `CODE(text)` | | コードブロック（中身は自動でエスケープ） |
| `SHOT(file, 説明, marks, opt)` | 4. を参照 | キャプチャと目印 |
| `MARKS(items, opt)` | `MARKS([['1', '…'], ['2', '…']])` | 目印の番号と説明 |
| `E(表名, 補足, 列, 色)` | 7. を参照 | ER 図のエンティティ |
| `esc(s)` | | HTML のエスケープ |
| `renderBoard`・`BoardEngine`・`BOARD_*` | | エンジン本体 |

HTML を直接書いてもよい（`<code>`・`<strong>`・`<a class="dads-link">` など）。dads-html の部品（`references/components.md`）の中で使えるのは build が埋め込むものだけ。

## 4. キャプチャと目印

```js
sum: `${SHOT('s3-1-detail.png', '予約詳細（serviceAdmin で表示）', [
  { n: '1', x: 20.6, y: 18.7, w: 71.1, h: 14.0, to: ['A5'] },                 // 枠の右から A5 へ
  { n: '2', x: 89.7, y: 47.0, w: 8.4,  h: 4.2,  to: [['A7', .3], ['A12']] },  // 2 本。A7 は枠の上から 30% の高さから出す
  { n: '3', x: 27.1, y: 67.0, w: 5.7,  h: 32.5, to: [['A4', .5, 'down']] },   // 枠の下から画像の下の溝へ下ろしてから出す
  { n: '4', x: 2.5,  y: 60.0, w: 20.0, h: 4.0,  no: true },                   // 灰色の点線（変更なし）。線は引かない
])}
${MARKS([['1', '個人情報の項目を、権限が無ければ空にする（予約詳細 API（A5））'], ['2', '…'], ['3', '…'], ['4', '変えない', { no: true }]])}`
```

- `x・y・w・h` は**画像の幅・高さに対する %**。撮るときに対象の要素の `getBoundingClientRect()` を測って求める（SKILL.md の「2. 材料を集める」）。目分量で置かない。
- 目印のあるキャプチャは、すぐ下に**目印の無い原本**が自動で付く（`SHOT(…, …, marks, { orig: false })` で付けない）。
- `to` に書いたカードへ線が引かれる。行き先が左の列にあれば左へ、右にあれば右へ出る。行き先が今のボードに無ければ線は引かない（監査で警告）。
- 線の出し方：省略は枠の横から水平。`'down'` は枠の下から画像の下の溝を通す（溝の高さは本数に合わせて自動で取る）。`'up40'`・`'dn60'` は枠の上・下から画像の高さ 40%・60% の所まで縦に動かしてから横へ出す。横の線がほかの枠を横切るときや、線が交差するときに使う。
- 線の端に「S3-2」のように `カードの id（wireLabel）-番号` が出る。
- 画像は `captures/`（`imageDir`）に置く。同じ画像を何枚のカードで使ってもよい。

## 5. 節（section）の種類

ボードは**行（rows）の並び**で、行は**節の並び**。節は左から右へ、行は上から下へ積む。節に `title` を付けると見出し（h2）が付き、バーに「その節へ移動」のボタンが出る（2 つ以上あるとき）。

### tldr — 一文の結論と要点

```js
{ kind: 'tldr', title: '画面は 4 つ、API は 12 本のうち 9 本の仕様を変える', cols: [
  ['<strong>範囲</strong>：…', '…'],
  ['<strong>個人情報</strong>：…'],
  ['<strong>決めること 7 件</strong>：…'],
] }
```

行に 1 つだけ置くと、ボードの幅いっぱいに広がる。**TL;DR は押さずに全部読めるように**、詳細を持たない。`cols` の要素は文字列の配列（箇条書き）か HTML。

### columns — 列に分けて置く（修正箇所・動作確認の基本形）

```js
{ kind: 'columns', id: 'main', cols: [
    { id: 'me',     title: '全画面で呼ぶ API', sub: '/me（A12）', w: 600 },
    { id: 'screen', title: '画面（mobipf-admin）', sub: '赤い枠が直す所', w: 960 },
    { id: 'api',    title: 'API（mobipf-backend）', sub: '線の来る高さに並べた', w: 600, gap: 80 },
    { id: 'er',     title: 'テーブル（ER 図）', sub: '左の API が使う表', w: 840, companion: 'api' },
    { id: 'spec',   title: '共通の仕様', w: 620 },
  ],
  cards: { me: ['A12'], screen: ['S1', 'S2', 'S3'], api: ['A2', 'A4', 'A5'], spec: ['C1', 'C2'] } }
```

- `w` は列の幅、`gap` は**その列の右**の空き（既定 240）。関係の強い隣どうし（API と ER 図）だけ狭くする。
- **軸の列**：目印から別の列へ線が出るカードを持つ列（ふつうは画面）。軸のカードを上から順に置き、その線の行き先のカードを、**線の来る高さ**に揃えて置く。次の軸のカードは、前の軸のカードの下端と、前の組の行き先のカードの下端のうち、より下から置く（画面の下が空いてもよい。行き先が隣の画面の横にずれ込まない）。
- 線の来ない列（共通の仕様・決めることなど）は上から積む。
- `companion: 'api'` の列には、`api` 列のカードの `companion`（ER 図など）を同じ高さに置く。ER 図が広ければカードが広がる。
- 線の行き先は軸と**別の列**に置く。同じ列の中へ線を引くと折り返して見づらい。

### cards — 格子に並べる

```js
{ kind: 'cards', id: 'screens', title: '管理画面', sub: 'devi で撮影', ncol: 2, w: 1040, cards: ['SC1', 'SC2', 'SC3'] }
```

`ncol` 列の格子（既定 1 列）。行の高さはその行でいちばん高いカード。カードに `companion` があれば真下に置く。

### free — 位置を指定して置く（C4 の C1〜C3、コードの構成など）

```js
{ kind: 'free', id: 'c2', title: 'C2 コンテナ図（C4 model）', sub: '線は「何をするか［手段］」、破線は非同期', legend: 'c4',
  items: [ ['P_OPS', 0, 300], ['F_ADMIN', 620, 300], ['API', 1240, 300], ['Q_UP', 1860, 0], ['DB', 1860, 600], ['LINE', 2560, 0] ],
  boundaries: [{ ids: ['F_ADMIN', 'API', 'Q_UP', 'DB'], label: 'mobi［ソフトウェアシステム］', sub: 'AWS 上の mobipf-backend と各フロント' }],
  legendAt: [2560, 600] }
```

- `items` は `[カード id, x, y, 幅]`（節の中の座標。幅は省略時 C4 のカードなら 380）。
- **先に座標の台帳を書いてから置く。** 横に並べるカードの間は 240px 以上空ける（線の上に「何をするか［手段］」のラベルが 2 行で載る）。縦は 160px 以上。
- C4 のカードは `c4` を付ける：`person`（人）・`container`（コンテナ）・`component`（コンポーネント）・`store`（データストア）・`queue`（キュー）・`ext`（外部システム。灰色・破線）。`tech` は［ ］で出る。
- `boundaries` はシステムの境界（破線の角丸）。下に名札のぶんの余白を取る（`padBottom`、既定 120）。
- `legend: 'c4'` で、使った種類と線の見方の凡例カードを置く（`legendAt` で位置、省略時は右端）。
- C4 で描く階層：C1 は人と外部システムとの関係だけ、C2 はデプロイの単位（SPA・API・キュー・DB・バッチ）、C3 は 1 つのコンテナの中の部品。1 枚に混ぜない。

### er — ER 図 1 枚

```js
{ kind: 'er', id: 'er', title: 'ER 図（IE 記法）', sub: '緑の見出しが足したテーブル', er: 'LINE', w: 1600 }
```

## 6. カード同士の線（links）

```js
links: [
  ['P_OPS', 'F_ADMIN', '車両と LINE アカウントを紐付ける', 'ブラウザ'],
  ['F_ADMIN', 'API', '一覧・更新を呼ぶ', 'HTTPS/JSON'],
  ['API', 'Q_UP', 'ステータス変更を積む', 'SQS', { async: true }],
  ['W_SEND', 'LINE', 'Push する', 'HTTPS', { fs: 'R', ts: 'L', lt: .3 }],
  ['LINE', 'API', 'Webhook を送る', 'HTTPS', { arc: 280 }],
  ['B_CLEAN', 'DB', '古い行を消す', 'SQL', { via: [['sx', 1430], ['ex', 1430]] }],
]
```

`[from, to, 何をするか, 手段, opt]`。両端のカードが今のボードにあるときだけ引く。opt:

| キー | 意味 |
|---|---|
| `fs`・`ts` | 出る辺・入る辺（`L`・`R`・`T`・`B`）。省略時は位置関係から決める |
| `fp`・`tp` | 辺の上の位置（0〜1）。省略時は、同じ辺に付く線の数で等分し、相手の位置の順に並べる |
| `async` | 破線（キュー・イベントを通る非同期） |
| `arc` | 上へ膨らませる高さ（px）。逆向きの線（応答・Webhook）を分けるとき |
| `via` | 折れ線の点 `[[x, y], …]`。x・y は **from のカードがある節の中の座標**。`'sx'`・`'ex'`・`'sy'`・`'ey'` は始点・終点の値 |
| `lt` | ラベルの位置（線の上の割合。既定 .5）。ラベルどうしが重なるときにずらす |
| `group`・`color` | 線の色（省略時は from のカード、from が人・外部システムなら to のカードの色） |
| `head: false`・`both: true` | 矢じりを付けない・両端に付ける |

ラベルは「何をするか」を動詞で書き、手段（プロトコル・実体名）を［ ］に分ける。

## 7. ER 図（ers）

```js
ers: {
  A5: { title: '予約詳細 API（A5）が使うテーブル', root: 'reservation',
    path: 'mobipf-backend prisma/schema.prisma（main a1e9db6）',
    ents: [
      E('reservation', '読む', [
        ['id', 'BIGINT UNSIGNED', 'PK'],
        ['area_id', 'BIGINT UNSIGNED', 'FK AREA', '範囲の判定に使う'],
        ['user_id', 'VARCHAR(64) NULL', 'FK PI'],
        ['status', 'TINYINT', 'W', 'キャンセルで書き換える'],
      ]),
      E('area', '読む', ['id|PK', 'name|UK']),                       // 短く書くなら '列名|印|補足'
      E('user', '読まない', ['id|PK', 'last_name||予約者の姓'], 'muted'),
      E('admin_grant_scopes', '871 で足す', ['id|PK', 'area_id|FK AREA'], 'new'),
    ],
    rels: [
      ['reservation.area_id', 'area.id'],
      ['reservation.user_id', 'user.id'],                 // 型に NULL があるので参照先の端は「0 か 1」
      ['admin_grant_scopes.area_id', 'area.id', { nofk: true }],  // 外部キー制約が無い（点線）
    ],
    notes: ['今：…', '871 で：…'],                          // 図の下の「読み方」。HTML の文字列でもよい
  },
}
```

- **IE 記法（カラスの足）で描く。** 線の端の記号は、外部キーの列の NULL 可・一意から自動で決まる（参照先の端：NOT NULL なら「1 だけ」、NULL 可なら「0 か 1」。外部キー側：単独で一意なら「0 か 1」、そうでなければ「0 以上」）。凡例は自動で付く（`legend: false` で外す。同じボードに何枚も出すときは 1 枚目だけにしてよい）。
- 列は `[列名, 型, 印, 補足]`。**型と NULL 可はスキーマ（schema.prisma・migration・DDL）から写す。** 推測で書かない。印は `PK`・`FK`・`UK`（`UK1` のように番号が同じ列で複合一意）と `erTags` のキー（`AREA` など）。PK かつ FK の列は識別リレーションシップ（実線）になる。
- 明示的に `{ null: true }`・`{ uniq: true }` を rel に付けて上書きできる。
- 箱の色 `tone`：`'new'`（足した表。緑の見出し）・`'write'`（書き換える表。橙の枠）・`'muted'`（関係を示すために載せた、読まない表。灰色）。
- 配置：`root` からたどった距離で段を決めて左から右へ並べる。並びを決めたいときは `layers: [['line_channel'], ['line_account', 'area'], …]` を書く（同じ段どうしの線は右の溝を回る。段を 2 つ以上またぐ線は引けないので、監査が警告する）。
- テーブル名・列名は実際の名前（`@@map`・`@map` の後）。図に載せる列は、話に関係する列と鍵だけに絞る。

## 8. ボードの切り替えと URL

```js
views: [
  { id: 'all', label: '全体', sub: '全画面・全 API・共通の仕様・決めること', rows: [ … ] },
  { id: 'S2',  label: 'S2 一覧', sub: 'A2・A3・A4・A11 と ER 図', rows: [ … ] },
]
```

- ボードが 2 枚以上あると、左にサイドバーが出る。**全体のボードが大きくなりすぎたら**（ER 図を全 API に付けたなど）、全体からは外して、項目ごとのボードに分ける。
- URL：`#S2` でそのボード、`#S2/main` でその節を画面に合わせて開く。ボードが 1 枚なら `#節の id`。報告ではこの形の URL を添える。
- 操作：ドラッグとホイールで移動、Ctrl（⌘）＋ホイールかピンチで拡大縮小、`+`・`-`・`0`（全体）キー、Esc で詳細を全部閉じる。カードに乗せると、そのカードの線だけが強調される。
