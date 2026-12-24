-- Migration number: 0003 	 2026-12-14T14:39:56.412Z
CREATE TABLE merchant_rules (
    id TEXT PRIMARY KEY NOT NULL,
    user_id TEXT NOT NULL,
    merchant TEXT NOT NULL,
    category TEXT NOT NULL,
    created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,

    UNIQUE (user_id, merchant),

    FOREIGN KEY (user_id)
        REFERENCES users(id) ON DELETE CASCADE
);