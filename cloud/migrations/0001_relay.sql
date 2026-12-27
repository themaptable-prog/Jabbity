-- One blinded mailbox per device. There is no account or email table.
CREATE TABLE packets (
 box TEXT NOT NULL,
 id TEXT NOT NULL,
 body TEXT NOT NULL,
 expires INTEGER NOT NULL,
 PRIMARY KEY(box, id)
);
CREATE INDEX packets_expiry ON packets(expires);
CREATE TABLE snapshots (
 slot TEXT PRIMARY KEY,
 body TEXT NOT NULL,
 written INTEGER NOT NULL
);
