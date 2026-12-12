-- likes（いいね）・comments（コメント）・follows（フォロー）。定義は docs/04_er_diagram.md 2. と一致させる。
-- タイムラインのいいね数・コメント数・「フォロー中」の取得で参照するため、投稿と同時に作る。
-- 書き込む API は、それぞれの機能（いいね F-14、コメント F-11、フォロー F-19）を作るときに追加する。
-- 適用済みのこのファイルは編集しない。変更は V5 以降のファイルで行う。
CREATE TABLE likes (
  id         BIGINT      GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  user_id    BIGINT      NOT NULL REFERENCES users (id) ON DELETE CASCADE,
  post_id    BIGINT      NOT NULL REFERENCES posts (id) ON DELETE CASCADE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),

  -- 同じ人が同じ投稿に 2 回いいねできないようにする
  CONSTRAINT uq_likes_user_id_post_id UNIQUE (user_id, post_id)
);

-- いいね数の集計
CREATE INDEX idx_likes_post_id ON likes (post_id);

CREATE TABLE comments (
  id         BIGINT       GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  user_id    BIGINT       NOT NULL REFERENCES users (id) ON DELETE CASCADE,
  post_id    BIGINT       NOT NULL REFERENCES posts (id) ON DELETE CASCADE,
  content    VARCHAR(280) NOT NULL,
  created_at TIMESTAMPTZ  NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ  NOT NULL DEFAULT now()
);

-- 投稿詳細でのコメント一覧の取得・コメント数の集計
CREATE INDEX idx_comments_post_id_created_at ON comments (post_id, created_at);
CREATE INDEX idx_comments_user_id ON comments (user_id);

CREATE TABLE follows (
  id          BIGINT      GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  follower_id BIGINT      NOT NULL REFERENCES users (id) ON DELETE CASCADE,
  followed_id BIGINT      NOT NULL REFERENCES users (id) ON DELETE CASCADE,
  created_at  TIMESTAMPTZ NOT NULL DEFAULT now(),

  -- 同じ人を 2 回フォローできないようにする（フォロー数の集計・フォロー中タイムラインの取得にも使う）
  CONSTRAINT uq_follows_follower_id_followed_id UNIQUE (follower_id, followed_id),
  -- 自分自身はフォローできない
  CONSTRAINT ck_follows_not_self CHECK (follower_id <> followed_id)
);

-- フォロワー数の集計
CREATE INDEX idx_follows_followed_id ON follows (followed_id);
