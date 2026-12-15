-- Cơ sở dữ liệu Flap Roast (Cloudflare D1 / SQLite). Chạy lại nhiều lần không sao.
CREATE TABLE IF NOT EXISTS scores (
  board TEXT NOT NULL,
  player TEXT NOT NULL,
  name TEXT NOT NULL,
  score INTEGER NOT NULL,
  skin TEXT NOT NULL,
  at INTEGER NOT NULL,
  PRIMARY KEY (board, player)
) WITHOUT ROWID;
CREATE INDEX IF NOT EXISTS scores_rank ON scores (board, score DESC, at, player);
CREATE INDEX IF NOT EXISTS scores_player ON scores (player);
-- thống kê ẩn danh: CHỈ số đếm theo ngày, không có mã người chơi / IP / thiết bị
CREATE TABLE IF NOT EXISTS counters (
  day TEXT NOT NULL,
  key TEXT NOT NULL,
  n INTEGER NOT NULL,
  PRIMARY KEY (day, key)
) WITHOUT ROWID;
CREATE TABLE IF NOT EXISTS feedback (
  id INTEGER PRIMARY KEY,
  at INTEGER NOT NULL,
  kind TEXT NOT NULL,
  text TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS feedback_at ON feedback (at);
