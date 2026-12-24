ALTER TABLE users ADD COLUMN cycle_start INTEGER NOT NULL DEFAULT 1
  CHECK (cycle_start BETWEEN 1 AND 31 AND typeof(cycle_start) = 'integer');
