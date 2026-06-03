CREATE TABLE IF NOT EXISTS public.tasks (
  id          BIGSERIAL PRIMARY KEY,
  title       TEXT        NOT NULL,
  status      TEXT        NOT NULL DEFAULT 'pending'
                CHECK (status IN ('pending', 'in_progress', 'done')),
  priority    TEXT        NOT NULL DEFAULT 'medium'
                CHECK (priority IN ('low', 'medium', 'high')),
  assignee    TEXT,
  due_date    DATE,
  created_at  TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at  TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS tasks_status_idx   ON public.tasks (status);
CREATE INDEX IF NOT EXISTS tasks_priority_idx ON public.tasks (priority);

CREATE OR REPLACE TRIGGER tasks_updated_at
  BEFORE UPDATE ON public.tasks
  FOR EACH ROW
  EXECUTE FUNCTION system.update_updated_at();

INSERT INTO public.tasks (title, status, priority, assignee, due_date) VALUES
  ('Draft homepage copy',         'pending',     'high',   'fendy',   CURRENT_DATE + 2),
  ('Migrate legacy WordPress DB', 'in_progress', 'high',   'fendy',   CURRENT_DATE + 5),
  ('Setup InsForge branch CI',    'pending',     'medium', 'hermes',  CURRENT_DATE + 7),
  ('Add visitor counter widget',  'done',        'low',    'fendy',   CURRENT_DATE - 1),
  ('Review SIPP scraper logs',    'in_progress', 'medium', 'hermes',  CURRENT_DATE + 1),
  ('Publish Q3 case statistics',  'pending',     'medium', 'fendy',   CURRENT_DATE + 10);
