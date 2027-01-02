-- The comment that this one answers
ALTER TABLE comments ADD COLUMN parent_id INTEGER REFERENCES comments (id);

-- A deleted comment that has replies stays as an empty place, without its text and writer.
ALTER TABLE comments ADD COLUMN deleted INTEGER NOT NULL DEFAULT 0;

CREATE INDEX comments_by_parent ON comments (parent_id);
