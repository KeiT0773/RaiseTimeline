# RaiseTimeline API 設計書

## 1. 文書情報

| 項目 | 内容 |
| --- | --- |
| 文書名 | RaiseTimeline API 設計書 |
| 版数 | 1.6 |
| 作成日 | 2026-11-22 |
| 最終更新日 | 2026-12-28 |
| ステータス | 作成中（認証・タイムライン・投稿・いいね・コメント・プロフィール・フォローの API。他の API は各機能の実装時に追加する） |
| 上位文書 | [要件定義書](01_requirements.md)、[機能一覧](02_features.md) 5.2 |
| 関連文書 | [機能別要件書：ログイン（認証）](features/auth.md)、[タイムライン](features/timeline.md)、[投稿](features/post.md)、[いいね](features/like.md)、[コメント](features/comment.md)、[プロフィール](features/profile.md)、[フォロー](features/follow.md)、[ER図・テーブル定義](04_er_diagram.md)、[技術スタック](05_tech_stack.md) |

本書は、バックエンド（Spring Boot）が画面（React）に提供する HTTP API の要求・応答の形を定める。機能一覧 5.2 の API 一覧（案）のうち、実装したものから正式な定義を本書に移す。

### 1.1 変更履歴

| 版数 | 日付 | 変更内容 |
| --- | --- | --- |
| 1.0 | 2026-11-22 | 初版作成。共通の規約（2.）と認証の API（3.）を定義 |
| 1.1 | 2026-12-12 | タイムライン・投稿の API（4.）を定義。2.4 の 403 に他人のデータの変更を、400 に一覧のカーソルの誤りを追加 |
| 1.2 | 2026-12-28 | いいねの API（5.）を定義 |
| 1.3 | 2026-12-28 | コメントの API（6.）を定義 |
| 1.4 | 2026-12-28 | プロフィール表示の API（7.）を定義 |
| 1.5 | 2026-12-28 | フォローの API（8.）を定義。2.4 の 400 に、自分自身のフォローを追加 |
| 1.6 | 2026-12-28 | プロフィール編集の API（7.3）を定義 |

---

## 2. 共通

### 2.1 基本

| 項目 | 内容 |
| --- | --- |
| ベースパス | `/api` |
| 形式 | 要求・応答とも JSON（`Content-Type: application/json`）。画像のアップロードだけ `multipart/form-data`（投稿の API で定義する） |
| 項目名 | キャメルケース（`displayName`） |
| 日時 | ISO 8601（UTC、例：`2026-11-22T06:47:16Z`）。画面で日本時間に変換して表示する |
| オリジン | 画面と API を同じオリジンで配信する（開発時は Vite のプロキシ。[技術スタック](05_tech_stack.md) 4.）。CORS は使わない |

### 2.2 認証（ログイン状態）

ログイン状態は 2 つのトークンで持つ（[auth](features/auth.md) 3.）。どちらもサーバーが `Set-Cookie` で渡し、ブラウザが自動で送る。画面の JavaScript からは読めない（`HttpOnly`）。

| Cookie | 中身 | 有効期限 | 属性 | 送られる先 |
| --- | --- | --- | --- | --- |
| `access_token` | JWT（HS256 で署名。`sub` はユーザー ID） | 15 分 | `HttpOnly`、`SameSite=Lax`、本番は `Secure` | `Path=/api`：すべての API |
| `refresh_token` | ランダムな値（JWT ではない） | 14 日 | `HttpOnly`、`SameSite=Lax`、本番は `Secure` | `Path=/api/auth`：更新・ログアウトの API だけ |

- ログインが必要な API は、`access_token` が無い・期限切れ・改ざんされている場合に **401** を返す
- 画面は 401 を受け取ったら `POST /api/auth/refresh` を 1 回呼び、成功したら元の要求をやり直す。更新も 401 ならログイン画面へ移す
- ログアウトや更新の失敗時は、サーバーが `Max-Age=0` の `Set-Cookie` で 2 つの Cookie を削除する
- サーバーはセッションを作らない（`JSESSIONID` は発行しない）

### 2.3 CSRF 対策

トークンを Cookie で送るため、状態を変える要求（POST / PUT / PATCH / DELETE）は CSRF のトークンを確かめる（[auth](features/auth.md) F-04）。

1. サーバーは応答の `Set-Cookie` で `XSRF-TOKEN` を渡す（JavaScript から読める。最初の GET で発行される）
2. 画面は状態を変える要求のたびに、Cookie の `XSRF-TOKEN` の値を `X-XSRF-TOKEN` ヘッダーに入れて送る。ログイン後に値が変わることがあるので、送るたびに Cookie から読み直す
3. ヘッダーが無い、または値が合わない要求は **403** になる

ログイン・新規登録・更新・ログアウトの API も対象になる。画面は起動時に `GET /api/auth/me` を呼んで `XSRF-TOKEN` を受け取ってから、これらを呼ぶ。

### 2.4 エラー応答

エラーは RFC 9457 の ProblemDetail（`Content-Type: application/problem+json`）で返す。

```json
{
  "title": "Bad Request",
  "status": 400,
  "detail": "入力内容に誤りがあります",
  "instance": "/api/auth/signup",
  "errors": [
    { "field": "username", "message": "ユーザー名は半角英数字と _ で 3〜15 文字にしてください" },
    { "field": "passwordConfirmation", "message": "パスワードが一致しません" }
  ]
}
```

| 項目 | 内容 |
| --- | --- |
| `detail` | 画面にそのまま表示できる日本語の文言 |
| `type` | 使わない（RFC 9457 の既定値 `about:blank` のため、応答には含まれない） |
| `errors` | 項目ごとのエラー（入力の誤り・重複のときだけ）。`field` は要求の項目名。1 つの項目に複数の誤りがあるときは、同じ `field` で複数の要素になる。画面は該当する入力欄の下に `message` を表示する |

| ステータス | 使う場面 |
| --- | --- |
| 400 | 入力制約の違反（`errors` あり。`detail` は「入力内容に誤りがあります」）、JSON の形式の誤り・一覧のカーソルの形式の誤り（`detail` は「要求の形式が正しくありません」）、自分自身のフォロー（8.1） |
| 401 | 未ログイン、トークンの期限切れ・改ざん、ログイン失敗、更新の失敗 |
| 403 | CSRF のトークンが無い・合わない、他人のデータを変更しようとした（`detail` あり。例：「この投稿を変更する権限がありません」） |
| 404 | 対象が存在しない |
| 409 | 一意であるべき値の重複（`errors` あり） |

---

## 3. 認証

| メソッド | パス | 内容 | ログイン | 機能 ID |
| --- | --- | --- | --- | --- |
| POST | `/api/auth/signup` | ユーザー作成（そのままログイン） | 不要 | F-01 |
| POST | `/api/auth/login` | ログイン | 不要 | F-02 |
| POST | `/api/auth/refresh` | トークンの更新 | 不要（`refresh_token` を使う） | F-04 |
| POST | `/api/auth/logout` | ログアウト | 不要（期限切れでも呼べる） | F-03 |
| GET | `/api/auth/me` | ログイン中の利用者の情報 | 必要 | F-04 |

ログインが「不要」の API も、POST は CSRF のトークンが必要（2.3）。

### 3.1 利用者の情報（共通の応答）

新規登録・ログイン・`/me` は、同じ形で利用者の情報を返す。パスワードのハッシュやトークンは本文に含めない。

```json
{ "id": 5, "username": "Hanako", "displayName": "山田花子" }
```

| 項目 | 型 | 内容 |
| --- | --- | --- |
| `id` | number | ユーザー ID |
| `username` | string | @ID（登録時に入力した大文字・小文字のまま） |
| `displayName` | string | 表示名 |

### 3.2 `POST /api/auth/signup`

```json
{
  "username": "Hanako",
  "displayName": "山田花子",
  "email": "hanako@example.com",
  "password": "password123",
  "passwordConfirmation": "password123"
}
```

- 前後の空白を除いてから検証する。`email` は小文字にそろえて保存する
- 入力制約と文言は [auth](features/auth.md) 5.

| 結果 | ステータス | 本文 | Cookie |
| --- | --- | --- | --- |
| 成功 | 201 | 利用者の情報（3.1） | `access_token`・`refresh_token` を発行 |
| 入力制約の違反 | 400 | ProblemDetail（`errors` あり） | — |
| ユーザー名（大文字と小文字を区別しない）・メールの重複 | 409 | ProblemDetail（`errors` に重複した項目をすべて。文言は「このユーザー名は既に使われています」「このメールアドレスは既に登録されています」） | — |

### 3.3 `POST /api/auth/login`

```json
{ "email": "hanako@example.com", "password": "password123" }
```

| 結果 | ステータス | 本文 | Cookie |
| --- | --- | --- | --- |
| 成功 | 200 | 利用者の情報（3.1） | `access_token`・`refresh_token` を発行 |
| メールアドレスまたはパスワードの誤り | 401 | ProblemDetail（`detail`：「メールアドレスまたはパスワードが正しくありません」。どちらが誤りかは区別しない） | — |
| 入力が空など | 400 | ProblemDetail（`errors` あり） | — |

### 3.4 `POST /api/auth/refresh`

本文なし。`refresh_token` の Cookie を使う。

| 結果 | ステータス | 本文 | Cookie |
| --- | --- | --- | --- |
| 成功 | 204 | なし | 2 つとも新しい値で発行し直す（使った `refresh_token` は無効になる） |
| `refresh_token` が無い・期限切れ・無効（使用済み、ログアウト済み） | 401 | ProblemDetail | 2 つとも削除 |

### 3.5 `POST /api/auth/logout`

本文なし。`refresh_token` があれば DB から削除する（無くても成功する）。

| 結果 | ステータス | 本文 | Cookie |
| --- | --- | --- | --- |
| 成功 | 204 | なし | 2 つとも削除 |

### 3.6 `GET /api/auth/me`

| 結果 | ステータス | 本文 |
| --- | --- | --- |
| ログイン中 | 200 | 利用者の情報（3.1） |
| 未ログイン・期限切れ・改ざん | 401 | ProblemDetail |

画面は起動時にこの API で、ログイン状態の確認と `XSRF-TOKEN` の受け取りを行う。

---

## 4. タイムライン・投稿

| メソッド | パス | 内容 | ログイン | 機能 ID |
| --- | --- | --- | --- | --- |
| GET | `/api/posts?tab=&before=` | タイムライン（20 件） | 必要 | F-05〜F-07, F-21 |
| GET | `/api/posts/new-count?tab=&after=` | 新しい投稿の件数 | 必要 | F-25 |
| POST | `/api/posts` | 投稿作成 | 必要 | F-08 |
| GET | `/api/posts/{id}` | 投稿詳細 | 必要 | F-09 |
| PATCH | `/api/posts/{id}` | 本文の編集 | 必要 | F-24 |
| DELETE | `/api/posts/{id}` | 投稿削除 | 必要 | F-10 |

画像添付（F-17）は未実装。実装するときに、`POST /api/posts` を `multipart/form-data` にし、投稿に画像の項目を足す。

### 4.1 投稿（共通の応答）

一覧・詳細・作成・編集は、同じ形で投稿を返す。

```json
{
  "id": 42,
  "content": "初投稿です。\nよろしくお願いします。",
  "createdAt": "2026-12-12T03:04:05.123456Z",
  "edited": false,
  "author": { "id": 5, "username": "Hanako", "displayName": "山田花子" },
  "likesCount": 3,
  "commentsCount": 2,
  "likedByMe": true,
  "mine": false
}
```

| 項目 | 型 | 内容 |
| --- | --- | --- |
| `id` | number | 投稿 ID |
| `content` | string | 本文（前後の空白を除いたもの）。画面はエスケープして表示し、改行を反映する |
| `createdAt` | string | 投稿日時（UTC） |
| `edited` | boolean | 本文を編集したことがあるか。true なら「（編集済み）」を表示する（[post](features/post.md) F-24） |
| `author` | object | 投稿者（`id`・`username`・`displayName`） |
| `likesCount` / `commentsCount` | number | いいね数・コメント数（0 件でも 0） |
| `likedByMe` | boolean | ログイン中の利用者がいいね済みか |
| `mine` | boolean | ログイン中の利用者の投稿か。true のときだけ [編集] [削除] を出す |

### 4.2 `GET /api/posts?tab=all|following&before=<カーソル>`

| パラメーター | 内容 |
| --- | --- |
| `tab` | `following` なら「フォロー中」（フォローしているユーザーと自分の投稿）。それ以外・省略は「すべて」 |
| `before` | 前のページの `nextCursor`。省略すると先頭から |

投稿日時の新しい順（同じ日時なら投稿 ID の大きい順）に 20 件を返す。続きは「`before` の位置より古いもの」を取るため、読み込みの途中で投稿が増えても重複しない（[ER図・テーブル定義](04_er_diagram.md) 3.1）。

```json
{
  "posts": [ { "id": 42, "content": "…" } ],
  "nextCursor": "2026-12-11T09:00:00.000001Z_23",
  "headCursor": "2026-12-12T03:04:05.123456Z_42"
}
```

| 項目 | 内容 |
| --- | --- |
| `posts` | 投稿（4.1）の配列。最大 20 件 |
| `nextCursor` | 続きを取るときに `before` に付ける値。続きが無ければ `null` |
| `headCursor` | このページの先頭の投稿の位置。新着の件数（4.3）の `after` に付ける。投稿が無ければ `null` |

カーソルは「投稿日時（UTC）`_` 投稿 ID」の文字列。画面は中身を解釈せず、受け取った値をそのまま付ける（URL エンコードする）。

| 結果 | ステータス | 本文 |
| --- | --- | --- |
| 成功 | 200 | 上の形 |
| カーソルの形式の誤り | 400 | ProblemDetail（`detail`：「要求の形式が正しくありません」） |

### 4.3 `GET /api/posts/new-count?tab=all|following&after=<カーソル>`

`after` の位置より新しい投稿のうち、ログイン中の利用者以外の投稿を数える（[timeline](features/timeline.md) F-25）。`tab` の意味は 4.2 と同じ。`after` を省略すると全件を数える。画面は「20 件以上」までしか表示しないので、21 件で数えるのをやめる。

```json
{ "count": 3 }
```

| 結果 | ステータス | 本文 |
| --- | --- | --- |
| 成功 | 200 | `count`：0〜21 |
| カーソルの形式の誤り | 400 | ProblemDetail |

### 4.4 `POST /api/posts`

```json
{ "content": "初投稿です。" }
```

- 前後の空白を除いてから検証し、除いた値を保存する
- `content`：必須（空白だけは不可）、280 文字以内（コードポイント単位。絵文字も 1 文字）。文言は [post](features/post.md) 5.

| 結果 | ステータス | 本文 |
| --- | --- | --- |
| 成功 | 201（`Location: /api/posts/{id}`） | 作成した投稿（4.1） |
| 入力制約の違反 | 400 | ProblemDetail（`errors` あり。`field` は `content`） |

### 4.5 `GET /api/posts/{id}`

| 結果 | ステータス | 本文 |
| --- | --- | --- |
| 成功 | 200 | 投稿（4.1） |
| 存在しない（削除済みを含む） | 404 | ProblemDetail（`detail`：「この投稿は存在しないか、削除されました」） |

### 4.6 `PATCH /api/posts/{id}`

```json
{ "content": "誤字を直しました。" }
```

- `content` の検証は 4.4 と同じ
- 本文が変わったときだけ編集済み（`edited: true`）になる。投稿日時と並び順は変わらない

| 結果 | ステータス | 本文 |
| --- | --- | --- |
| 成功 | 200 | 編集後の投稿（4.1） |
| 入力制約の違反 | 400 | ProblemDetail（`errors` あり） |
| 他人の投稿 | 403 | ProblemDetail（`detail`：「この投稿を変更する権限がありません」） |
| 存在しない（削除済みを含む） | 404 | ProblemDetail（`detail`：「この投稿は既に削除されています」） |

### 4.7 `DELETE /api/posts/{id}`

本文なし。投稿のいいね・コメントも一緒に削除する。

| 結果 | ステータス | 本文 |
| --- | --- | --- |
| 成功 | 204 | なし |
| 他人の投稿 | 403 | ProblemDetail（`detail`：「この投稿を変更する権限がありません」） |
| 存在しない（削除済みを含む） | 404 | ProblemDetail（`detail`：「この投稿は既に削除されています」） |

---

## 5. いいね

| メソッド | パス | 内容 | ログイン | 機能 ID |
| --- | --- | --- | --- | --- |
| POST | `/api/posts/{id}/like` | いいねを付ける | 必要 | F-14 |
| DELETE | `/api/posts/{id}/like` | いいねを外す | 必要 | F-14 |

自分がいいね済みか（F-15）は、投稿（4.1）の `likedByMe` で返す。

### 5.1 `POST /api/posts/{id}/like`・`DELETE /api/posts/{id}/like`

要求の本文なし。どちらも同じ操作を 2 回受けても結果は変わらない（いいね済みの投稿に POST しても、エラーにせず件数も増やさない）。応答は、操作した後の最新の状態を投稿（4.1）と同じ項目名で返す。

```json
{ "likesCount": 4, "likedByMe": true }
```

| 結果 | ステータス | 本文 |
| --- | --- | --- |
| 成功（変化が無かった場合を含む） | 200 | 上の形 |
| 投稿が存在しない（削除済みを含む） | 404 | ProblemDetail（`detail`：「この投稿は存在しないか、削除されました」） |

---

## 6. コメント

| メソッド | パス | 内容 | ログイン | 機能 ID |
| --- | --- | --- | --- | --- |
| GET | `/api/posts/{id}/comments` | コメント一覧 | 必要 | F-12 |
| POST | `/api/posts/{id}/comments` | コメント作成 | 必要 | F-11 |
| DELETE | `/api/comments/{id}` | コメント削除 | 必要 | F-13 |

### 6.1 コメント（共通の応答）

```json
{
  "id": 7,
  "content": "僕も今ちょうど同じところをやってます！",
  "createdAt": "2026-12-28T03:04:05.123456Z",
  "author": { "id": 5, "username": "Hanako", "displayName": "山田花子" },
  "mine": true
}
```

| 項目 | 型 | 内容 |
| --- | --- | --- |
| `id` | number | コメント ID |
| `content` | string | 本文（前後の空白を除いたもの）。画面はエスケープして表示し、改行を反映する |
| `createdAt` | string | コメントした日時（UTC） |
| `author` | object | コメントした人（`id`・`username`・`displayName`） |
| `mine` | boolean | ログイン中の利用者のコメントか。true のときだけ [削除] を出す |

### 6.2 `GET /api/posts/{id}/comments`

| 結果 | ステータス | 本文 |
| --- | --- | --- |
| 成功 | 200 | コメント（6.1）の配列。古い順（同じ日時ならコメント ID の小さい順）に全件。無ければ `[]` |
| 投稿が存在しない（削除済みを含む） | 404 | ProblemDetail（`detail`：「この投稿は存在しないか、削除されました」） |

### 6.3 `POST /api/posts/{id}/comments`

```json
{ "content": "僕も今ちょうど同じところをやってます！" }
```

- 前後の空白を除いてから検証し、除いた値を保存する
- `content`：必須（空白だけは不可）、280 文字以内（コードポイント単位）。文言は [comment](features/comment.md) 5.

| 結果 | ステータス | 本文 |
| --- | --- | --- |
| 成功 | 201 | 作成したコメント（6.1） |
| 入力制約の違反 | 400 | ProblemDetail（`errors` あり。`field` は `content`） |
| 投稿が存在しない（削除済みを含む） | 404 | ProblemDetail（`detail`：「この投稿は存在しないか、削除されました」） |

### 6.4 `DELETE /api/comments/{id}`

本文なし。

| 結果 | ステータス | 本文 |
| --- | --- | --- |
| 成功 | 204 | なし |
| 他人のコメント（自分の投稿に付いたものを含む） | 403 | ProblemDetail（`detail`：「このコメントを削除する権限がありません」） |
| 存在しない（削除済みを含む） | 404 | ProblemDetail（`detail`：「このコメントは既に削除されています」） |

---

## 7. プロフィール

| メソッド | パス | 内容 | ログイン | 機能 ID |
| --- | --- | --- | --- | --- |
| GET | `/api/users/{username}` | プロフィール（件数・フォローの状態を含む） | 必要 | F-16, F-20 |
| GET | `/api/users/{username}/posts?before=` | そのユーザーの投稿一覧（20 件） | 必要 | F-16 |
| PATCH | `/api/me/profile` | 自分の表示名・自己紹介の更新 | 必要 | F-18 |

`{username}` は大文字と小文字を区別しない。

### 7.1 `GET /api/users/{username}`

```json
{
  "id": 5,
  "username": "Hanako",
  "displayName": "山田花子",
  "bio": "Rails 勉強中です。",
  "createdAt": "2026-11-22T06:47:16.123456Z",
  "postsCount": 12,
  "followingCount": 8,
  "followersCount": 15,
  "followedByMe": false,
  "followsMe": true,
  "me": false
}
```

| 項目 | 型 | 内容 |
| --- | --- | --- |
| `bio` | string / null | 自己紹介。未設定なら `null`。画面はエスケープして表示し、改行を反映する |
| `createdAt` | string | 登録日時（UTC） |
| `postsCount` | number | 投稿数 |
| `followingCount` / `followersCount` | number | フォロー数（このユーザーがフォローしている人数）・フォロワー数 |
| `followedByMe` | boolean | ログイン中の利用者が、このユーザーをフォローしているか |
| `followsMe` | boolean | このユーザーが、ログイン中の利用者をフォローしているか。true なら「フォローされています」を表示する |
| `me` | boolean | ログイン中の利用者自身か |

メールアドレスは返さない。

| 結果 | ステータス | 本文 |
| --- | --- | --- |
| 成功 | 200 | 上の形 |
| ユーザーが存在しない | 404 | ProblemDetail（`detail`：「このユーザーは存在しません」） |

### 7.2 `GET /api/users/{username}/posts?before=<カーソル>`

応答の形・並び順・`before` の意味は、タイムライン（4.2）と同じ。

| 結果 | ステータス | 本文 |
| --- | --- | --- |
| 成功 | 200 | 4.2 と同じ形 |
| カーソルの形式の誤り | 400 | ProblemDetail |
| ユーザーが存在しない | 404 | ProblemDetail（`detail`：「このユーザーは存在しません」） |

### 7.3 `PATCH /api/me/profile`

```json
{ "displayName": "山田花子", "bio": "Rails 勉強中です。" }
```

- 更新の対象は常にログイン中の利用者自身。ユーザーを指定する項目は無い（送っても無視する）
- 2 つの項目を毎回両方とも送る。前後の空白を除いてから検証し、除いた値を保存する
- `displayName`：必須、1〜30 文字。`bio`：0〜160 文字。空・空白だけ・省略は未設定（`null`）にする。文言は [profile](features/profile.md) 5.

アイコンの設定・削除は未実装。実装するときに `multipart/form-data` にし、アイコンの項目を足す。

| 結果 | ステータス | 本文 |
| --- | --- | --- |
| 成功 | 200 | 更新後のプロフィール（7.1） |
| 入力制約の違反 | 400 | ProblemDetail（`errors` あり。`field` は `displayName`・`bio`） |

---

## 8. フォロー

| メソッド | パス | 内容 | ログイン | 機能 ID |
| --- | --- | --- | --- | --- |
| POST | `/api/users/{username}/follow` | フォローする | 必要 | F-19 |
| DELETE | `/api/users/{username}/follow` | フォローを解除する | 必要 | F-19 |

### 8.1 `POST /api/users/{username}/follow`・`DELETE /api/users/{username}/follow`

要求の本文なし。どちらも同じ操作を 2 回受けても結果は変わらない（フォロー済みの相手に POST しても、エラーにしない）。応答は、操作した後の最新の状態をプロフィール（7.1）と同じ項目名で返す。

```json
{ "followersCount": 16, "followedByMe": true }
```

| 結果 | ステータス | 本文 |
| --- | --- | --- |
| 成功（変化が無かった場合を含む） | 200 | 上の形。`followersCount` は相手のフォロワー数 |
| 相手が自分自身 | 400 | ProblemDetail（`detail`：「自分自身はフォローできません」） |
| 相手が存在しない | 404 | ProblemDetail（`detail`：「このユーザーは存在しません」） |
