ALTER TABLE users ADD COLUMN hidden_menus TEXT NOT NULL DEFAULT '{}'
  CHECK (json_valid(hidden_menus) AND json_type(hidden_menus) = 'object');
