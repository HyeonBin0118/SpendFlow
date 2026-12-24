ALTER TABLE transactions ADD COLUMN is_income INTEGER NOT NULL DEFAULT 0
  CHECK (is_income=0 OR (is_income=1 AND manual=1 AND transaction_type='approval'
    AND budget_override IS NULL AND method IN ('계좌이체','현금')));
