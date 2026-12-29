-- No personal identifiers. Redemption discards the invitation digest.
CREATE TABLE relay_access (
 handle TEXT PRIMARY KEY,
 invitation TEXT UNIQUE,
 expires INTEGER,
 credential TEXT UNIQUE
);
CREATE TABLE snapshot_history (
 slot TEXT NOT NULL,
 written INTEGER NOT NULL,
 body TEXT NOT NULL,
 PRIMARY KEY(slot,written)
);
