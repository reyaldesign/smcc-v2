create table if not exists calendar_items (
  id         serial primary key,
  client_id  int  not null references clients(id) on delete cascade,
  day        date not null,
  title      text not null,
  network    text,                                          -- null = any platform
  idea_id    int  references ideas(id) on delete set null,  -- optional link to the idea it came from
  notes      text not null default '',
  created_by text,
  created_at timestamptz not null default now()
);
create index if not exists calendar_client_day on calendar_items (client_id, day);
