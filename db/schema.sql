-- Idempotent: runs on first boot of a fresh volume and can be re-applied any time.
-- Rule: every table holding client data has client_id, and every query is filtered by a client the user may open.

create table if not exists users (
  id            serial primary key,
  email         text not null,
  name          text not null,
  password_hash text,                       -- null for a person who will only use Google sign-in
  role          text not null default 'team' check (role in ('admin', 'team', 'viewer')),
  active        boolean not null default true,
  created_at    timestamptz not null default now(),
  last_login    timestamptz
);
create unique index if not exists users_email_uq on users (lower(email));

create table if not exists clients (
  id               serial primary key,
  name             text not null,
  industry         text not null default '',
  services         text not null default '',   -- what the client sells, for the services lens of research
  image            text,
  clickup_url      text,                        -- the client's ClickUp list
  last_report_url  text,
  last_report_at   date,
  next_report_due  date,
  archived         boolean not null default false,
  created_at       timestamptz not null default now()
);

-- Admins see every client without rows here. Team and viewer see only the clients listed.
create table if not exists client_access (
  user_id   int not null references users(id) on delete cascade,
  client_id int not null references clients(id) on delete cascade,
  primary key (user_id, client_id)
);

create table if not exists social_accounts (
  id                serial primary key,
  client_id         int  not null references clients(id) on delete cascade,
  network           text not null,
  handle            text,
  metricool_blog_id text,
  unique (client_id, network)
);

create table if not exists brand_profiles (
  client_id    int primary key references clients(id) on delete cascade,
  voice        text not null default '',
  tone         text not null default '',
  audience     text not null default '',
  cta_style    text not null default '',
  words_use    text[] not null default '{}',
  words_avoid  text[] not null default '{}',
  hashtags     text[] not null default '{}',
  colors       text not null default '',
  fonts        text not null default '',
  visual_notes text not null default '',
  dos          text not null default '',
  donts        text not null default '',
  source       text not null default 'manual',  -- manual | excel | clickup
  updated_by   text,
  updated_at   timestamptz not null default now()
);

-- Daily series in our own names: followers | views | visits | posts | gained | lost
create table if not exists daily_metrics (
  client_id int  not null references clients(id) on delete cascade,
  network   text not null,
  metric    text not null,
  day       date not null,
  value     double precision not null,
  primary key (client_id, network, metric, day)
);

create table if not exists posts (
  client_id    int  not null references clients(id) on delete cascade,
  network      text not null,
  url          text not null,
  kind         text,
  published_at timestamp not null,
  caption      text not null default '',
  image        text,
  views        int,
  reach        int,
  likes        int,
  comments     int,
  shares       int,
  saves        int,
  primary key (client_id, network, url)
);
create index if not exists posts_client_date on posts (client_id, published_at desc);

create table if not exists imports (
  id         serial primary key,
  client_id  int references clients(id) on delete cascade,
  kind       text not null,                    -- posts_csv | daily_csv | profile_xlsx
  filename   text,
  rows       int not null default 0,
  created_by text,
  created_at timestamptz not null default now()
);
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
alter table competitor_posts add column if not exists image_data bytea;
alter table competitor_posts add column if not exists image_type text;
create table if not exists sync_runs (
  id bigserial primary key,
  client_id integer not null references clients(id) on delete cascade,
  network text not null,
  ran_at timestamptz not null default now(),
  ok boolean not null,
  posts integer not null default 0,
  message text not null default ''
);
create index if not exists sync_runs_client on sync_runs (client_id, ran_at desc);

-- Facebook page ids (from Metricool brand settings) so the pages can be read publicly.
update social_accounts s set handle = v.fb
from (values
 ('4609385','1518537888412685'),('4612499','1031556033385707'),('4612507','113671730027361'),('4612513','120654287951573'),
 ('4612519','105589792370972'),('4612524','189719160884245'),('4612531','258081850725431'),('4612543','168760089662092'),
 ('4623635','196505103729536'),('4623646','196691600682236'),('4623661','1462206724005990'),('4623668','170653056282026'),
 ('4623671','311634998934021'),('4623682','216628298351264'),('4623687','372398292910247'),('4623704','245431272288589'),
 ('4623707','111465277856116'),('4623717','106518368759152'),('4715862','112117577026032'),('5098573','736695689526291'),
 ('5167790','729972530202322'),('5691969','859485733924557'),('6031544','1081995938328229'),('8208743','1206134715908585')
) as v(blog, fb)
where s.network = 'facebook' and s.metricool_blog_id = v.blog and s.handle is null;
