-- 0008_lesson_notes: a learner's private notes, one per lesson (v1.1).
--
-- Private: only the learner's own /api/me/notes endpoints read or write them. Faculty, administrators,
-- cohorts, reviews and portfolios never see them. They are included in the learner's data export and
-- removed with the account (ON DELETE CASCADE).

CREATE TABLE lesson_notes (
  user_id    TEXT NOT NULL REFERENCES users (id) ON DELETE CASCADE,
  lesson_id  TEXT NOT NULL,
  body       TEXT NOT NULL CHECK (length(body) BETWEEN 1 AND 10000),
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  PRIMARY KEY (user_id, lesson_id)
) STRICT;
