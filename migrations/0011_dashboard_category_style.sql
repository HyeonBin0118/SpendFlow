ALTER TABLE users ADD COLUMN dashboard TEXT CHECK(dashboard IS NULL OR json_type(dashboard)='array');
ALTER TABLE custom_categories ADD COLUMN display_name TEXT NOT NULL DEFAULT '';
ALTER TABLE custom_categories ADD COLUMN color TEXT NOT NULL DEFAULT '';
CREATE UNIQUE INDEX category_display_name ON custom_categories(user_id, display_name COLLATE NOCASE)
  WHERE display_name <> '';
