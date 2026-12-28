-- バックエンドのテスト（./gradlew check）が使うデータベース。開発用の raisetimeline とは分ける。
-- PostgreSQL の公式イメージが、データの保存先（volume）が空のとき（初回の起動）だけ実行する。
-- 既にデータがある環境では実行されないので、README の「検査・テスト」のコマンドで作る。
CREATE DATABASE raisetimeline_test;
