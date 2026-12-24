CREATE TABLE budget_plans (
 revision INTEGER PRIMARY KEY AUTOINCREMENT,
 user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
 month TEXT NOT NULL,
 recurring INTEGER NOT NULL CHECK (recurring IN (0,1)),
 items TEXT NOT NULL CHECK(json_valid(items)),
 UNIQUE(user_id, month, recurring)
);
CREATE INDEX budget_version ON budget_plans(user_id,revision);
CREATE TABLE custom_categories (
 user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
 name TEXT NOT NULL COLLATE NOCASE,
 PRIMARY KEY(user_id,name)
);
ALTER TABLE transactions ADD COLUMN budget_override TEXT;
