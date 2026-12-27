PRAGMA foreign_keys=ON;
CREATE TABLE IF NOT EXISTS ei_files (
 id TEXT PRIMARY KEY, task_id TEXT NOT NULL REFERENCES tasks(id), name TEXT NOT NULL,
 mime TEXT NOT NULL CHECK(mime IN ('image/png','image/jpeg','text/plain')), size INTEGER NOT NULL CHECK(size>0 AND size<=5242880),
 sha256 TEXT NOT NULL, bytes BLOB NOT NULL, source TEXT NOT NULL, observed_at TEXT NOT NULL,
 uploaded_by TEXT NOT NULL REFERENCES users(id), created_at TEXT NOT NULL,
 state TEXT NOT NULL CHECK(state IN ('pending','accepted','rejected','withdrawn')), review_note TEXT NOT NULL DEFAULT '', reviewed_by TEXT REFERENCES users(id),
 CHECK(length(bytes)=size), UNIQUE(task_id,sha256)
);
CREATE TRIGGER IF NOT EXISTS ei_immutable_bytes BEFORE UPDATE OF task_id,name,mime,size,sha256,bytes,source,observed_at,uploaded_by,created_at ON ei_files BEGIN SELECT RAISE(ABORT,'Immutable evidence'); END;
CREATE TABLE IF NOT EXISTS ei_previews (
 id TEXT PRIMARY KEY, actor_id TEXT NOT NULL REFERENCES users(id), digest TEXT NOT NULL,
 payload TEXT NOT NULL, result TEXT NOT NULL, created_at TEXT NOT NULL, expires_at TEXT NOT NULL,
 committed_at TEXT, commit_result TEXT
);
CREATE TABLE IF NOT EXISTS ei_receipts (
 id TEXT PRIMARY KEY, task_id TEXT NOT NULL REFERENCES tasks(id), attempt_id TEXT NOT NULL,
 digest TEXT NOT NULL, raw_receipt TEXT NOT NULL, answer_id TEXT REFERENCES answers(id),
 actor_id TEXT NOT NULL REFERENCES users(id), created_at TEXT NOT NULL, UNIQUE(task_id,attempt_id)
);
CREATE TABLE IF NOT EXISTS ei_links (
 receipt_id TEXT NOT NULL REFERENCES ei_receipts(id), file_id TEXT NOT NULL REFERENCES ei_files(id),
 PRIMARY KEY(receipt_id,file_id)
);
CREATE INDEX IF NOT EXISTS ei_file_task ON ei_files(task_id,created_at);
CREATE INDEX IF NOT EXISTS ei_preview_actor ON ei_previews(actor_id,created_at);
CREATE INDEX IF NOT EXISTS ei_receipts_answer ON ei_receipts(answer_id);
CREATE INDEX IF NOT EXISTS ei_links_file ON ei_links(file_id);
