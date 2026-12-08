create table if not exists competitors (
  id           serial primary key,
  client_id    int  not null references clients(id) on delete cascade,
  network      text not null,                -- instagram | tiktok
  handle       text not null,                -- without @
  name         text not null default '',
  followers    int,
  fetched_at   timestamptz,
  created_by   text,
  created_at   timestamptz not null default now(),
  unique (client_id, network, handle)
);

create table if not exists competitor_posts (
  id            serial primary key,
  client_id     int  not null references clients(id) on delete cascade,
  competitor_id int  not null references competitors(id) on delete cascade,
  network       text not null,
  url           text not null,
  kind          text,                        -- reel | video | carousel | image
  published_at  timestamptz,
  caption       text not null default '',
  image         text,
  views         int,
  likes         int,
  comments      int,
  shares        int,
  saves         int,
  duration      int,
  fetched_at    timestamptz not null default now(),
  unique (client_id, url)
);
create index if not exists cposts_client_date on competitor_posts (client_id, published_at desc);

create table if not exists research_notes (
  id               serial primary key,
  client_id        int  not null references clients(id) on delete cascade,
  competitor_id    int  references competitors(id) on delete set null,
  post_id          int  references competitor_posts(id) on delete set null,
  network          text,
  post_url         text,
  format           text not null default '',
  topic            text not null default '',
  hook             text not null default '',
  why_it_works     text not null default '',
  we_do_it         text not null default 'no',   -- yes | partly | no
  our_take         text not null default '',
  created_by       text,
  created_at       timestamptz not null default now()
);
create index if not exists notes_client on research_notes (client_id, created_at desc);
