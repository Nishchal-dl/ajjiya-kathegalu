-- Everything kept about listeners. Voice recordings and questions are never stored.

-- `code` is both the listener's ID and their private link.
CREATE TABLE listeners (
  code TEXT PRIMARY KEY,
  name TEXT,
  created_at TEXT NOT NULL
) STRICT;

CREATE TABLE progress (
  listener TEXT NOT NULL REFERENCES listeners (code),
  book TEXT NOT NULL,
  episode INTEGER NOT NULL,
  scene TEXT,
  furthest_line TEXT,
  finished INTEGER NOT NULL DEFAULT 0,
  opening_played INTEGER NOT NULL DEFAULT 0,
  last_heard_at TEXT NOT NULL,
  PRIMARY KEY (listener, book, episode)
) STRICT;

-- `question` says which of Ajji's three questions this replies to: act-1, before-moment or closing.
CREATE TABLE replies (
  listener TEXT NOT NULL REFERENCES listeners (code),
  book TEXT NOT NULL,
  episode INTEGER NOT NULL,
  question TEXT NOT NULL,
  words TEXT NOT NULL,
  replied_at TEXT NOT NULL,
  mentioned INTEGER NOT NULL DEFAULT 0,
  PRIMARY KEY (listener, book, episode, question)
) STRICT;

-- `lines` is JSON: each line with its caption and the name of its clip.
CREATE TABLE openings (
  listener TEXT NOT NULL REFERENCES listeners (code),
  book TEXT NOT NULL,
  episode INTEGER NOT NULL,
  status TEXT NOT NULL CHECK (status IN ('ready', 'failed')),
  lines TEXT NOT NULL DEFAULT '[]',
  PRIMARY KEY (listener, book, episode)
) STRICT;

CREATE TABLE spending (
  day TEXT NOT NULL,
  service TEXT NOT NULL,
  calls INTEGER NOT NULL DEFAULT 0,
  failures INTEGER NOT NULL DEFAULT 0,
  amount REAL NOT NULL DEFAULT 0,
  rupees REAL NOT NULL DEFAULT 0,
  PRIMARY KEY (day, service)
) STRICT;
