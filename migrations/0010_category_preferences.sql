ALTER TABLE custom_categories ADD COLUMN emoji TEXT NOT NULL DEFAULT '';
ALTER TABLE custom_categories ADD COLUMN archived INTEGER NOT NULL DEFAULT 0 CHECK(archived IN (0,1));
