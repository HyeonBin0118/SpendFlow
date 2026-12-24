CREATE TABLE users (
    id TEXT PRIMARY KEY NOT NULL,
    email TEXT NOT NULL UNIQUE COLLATE NOCASE,
    created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE api_tokens (
    id TEXT PRIMARY KEY NOT NULL,
    user_id TEXT NOT NULL,
    token_hash TEXT NOT NULL UNIQUE,
    created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
    revoked_at TEXT,

    FOREIGN KEY (user_id)
        REFERENCES users(id) ON DELETE CASCADE
);

CREATE TABLE transactions (
    id TEXT PRIMARY KEY NOT NULL,
    user_id TEXT NOT NULL,
    event_id TEXT NOT NULL,
    card_company TEXT NOT NULL,
    card_last4 TEXT,
    merchant TEXT NOT NULL,
    amount INTEGER NOT NULL CHECK (amount > 0),
    transaction_date TEXT NOT NULL,
    transaction_time TEXT NOT NULL,
    payment_type TEXT NOT NULL
        CHECK (payment_type IN ('lump_sum', 'installment')),
    installment_months INTEGER,
    category TEXT NOT NULL DEFAULT '미분류',
    transaction_type TEXT NOT NULL DEFAULT 'approval'
        CHECK (transaction_type IN ('approval', 'cancellation')),
    created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,

    UNIQUE (user_id, event_id),

    FOREIGN KEY (user_id)
        REFERENCES users(id) ON DELETE CASCADE
);

CREATE INDEX idx_transactions_user_date
ON transactions(user_id, transaction_date);