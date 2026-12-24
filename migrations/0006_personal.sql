-- 기존 단일 사용자만 마스터로 승격한다. 이미 다중 계정이면 자동으로 선택하지 않는다.
ALTER TABLE users ADD COLUMN is_master INTEGER NOT NULL DEFAULT 0 CHECK(is_master IN (0,1));
CREATE UNIQUE INDEX one_master ON users(is_master) WHERE is_master=1;
UPDATE users SET is_master=1 WHERE (SELECT COUNT(*) FROM users)=1;
ALTER TABLE users ADD COLUMN username TEXT COLLATE NOCASE;
CREATE UNIQUE INDEX unique_username ON users(username);
ALTER TABLE users ADD COLUMN headline TEXT NOT NULL DEFAULT '';
ALTER TABLE users ADD COLUMN theme TEXT NOT NULL DEFAULT 'blue';
ALTER TABLE users ADD COLUMN avatar TEXT NOT NULL DEFAULT '🐻';
ALTER TABLE users ADD COLUMN dark INTEGER;
CREATE TABLE invitation (
 slot INTEGER PRIMARY KEY CHECK(slot=1),
 code_hash TEXT NOT NULL,
 expires_at TEXT NOT NULL
);
ALTER TABLE transactions ADD COLUMN method TEXT NOT NULL DEFAULT '카드' CHECK(method IN ('현금','카드','계좌이체'));
ALTER TABLE transactions ADD COLUMN manual INTEGER NOT NULL DEFAULT 0;
