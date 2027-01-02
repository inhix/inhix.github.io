-- People who commented. Only a hash of the key in their browser is kept.
CREATE TABLE readers (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  key_hash TEXT NOT NULL UNIQUE,
  name TEXT NOT NULL,
  -- The name without case, accents, spaces or lookalike letters
  name_key TEXT NOT NULL UNIQUE,
  trusted INTEGER NOT NULL DEFAULT 0
);

CREATE TABLE comments (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  post TEXT NOT NULL,
  -- Empty for the author of the site
  reader_id INTEGER REFERENCES readers (id),
  body TEXT NOT NULL,
  approved INTEGER NOT NULL DEFAULT 0,
  created INTEGER NOT NULL,
  edited INTEGER
);

CREATE INDEX comments_by_post ON comments (post, created);
CREATE INDEX comments_by_reader ON comments (reader_id);
CREATE INDEX comments_waiting ON comments (approved, created);
