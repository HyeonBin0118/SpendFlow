CREATE TABLE income_categories (
 user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
 name TEXT NOT NULL,
 emoji TEXT NOT NULL DEFAULT '',
 archived INTEGER NOT NULL DEFAULT 0 CHECK(archived IN (0,1)),
 display_name TEXT NOT NULL DEFAULT '',
 color TEXT NOT NULL DEFAULT '',
 PRIMARY KEY(user_id,name)
);
CREATE UNIQUE INDEX income_display_name ON income_categories(user_id,display_name COLLATE NOCASE)
 WHERE display_name <> '';
-- 기존에 직접 입력한 수입 항목을 소유자별로 보존한다.
INSERT INTO income_categories(user_id,name)
 SELECT DISTINCT user_id,category FROM transactions WHERE is_income=1;
