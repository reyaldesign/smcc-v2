create table if not exists ideas (
  id         serial primary key,
  client_id  int  not null references clients(id) on delete cascade,
  title      text not null,
  notes      text not null default '',
  network    text,                              -- null = any platform
  status     text not null default 'idea',      -- idea | approved | production | done | rejected
  source     text not null default 'manual',    -- manual | ai
  flags      text[] not null default '{}',      -- brand check warnings
  created_by text,
  created_at timestamptz not null default now()
);
create index if not exists ideas_client_status on ideas (client_id, status, created_at desc);
