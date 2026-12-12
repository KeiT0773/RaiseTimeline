-- posts（投稿）。定義は docs/04_er_diagram.md 2. の posts と一致させる。
-- post_images（投稿画像）は、画像添付（F-17）を作るときに次の連番で追加する。
-- 適用済みのこのファイルは編集しない。変更は V4 以降のファイルで行う。
CREATE TABLE posts (
  id         BIGINT       GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  user_id    BIGINT       NOT NULL REFERENCES users (id) ON DELETE CASCADE,
  -- 本文。文字数（0〜280）はアプリで前後の空白を除いてから確かめる。画像のみの投稿は空文字
  content    VARCHAR(280) NOT NULL DEFAULT '',
  created_at TIMESTAMPTZ  NOT NULL DEFAULT now(),
  -- 本文を最後に編集した日時。作成時は created_at と同じ値（同じトランザクションの now()）になり、
  -- 本文を編集したときだけ更新する。created_at と違えば「（編集済み）」と表示する（post.md F-24）
  updated_at TIMESTAMPTZ  NOT NULL DEFAULT now()
);

-- タイムライン（すべて）の並び替え・続きの読み込み・新着の件数（ER 図 3.1〜3.3.1）
CREATE INDEX idx_posts_created_at_id ON posts (created_at DESC, id DESC);
-- フォロー中タイムライン・プロフィールの投稿一覧（ER 図 3.3）
CREATE INDEX idx_posts_user_id_created_at_id ON posts (user_id, created_at DESC, id DESC);
