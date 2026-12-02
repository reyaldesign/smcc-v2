#!/usr/bin/env bash
# One-off: copy clients, stats and posts from the old app's database into this app's database.
# Usage: bash db/migrate-from-old.sh <old-db-container> <new-db-container>
# Example (local): bash db/migrate-from-old.sh app-db-1 command-center-db-1
# Safe to run again: clients are matched by name, rows are upserted.
set -euo pipefail
OLD=${1:?old db container}
NEW=${2:?new db container}
old() { docker exec -i "$OLD" psql -U smcc smcc -q "$@"; }
new() { docker exec -i "$NEW" psql -U cc cc -q -v ON_ERROR_STOP=1 "$@"; }

new -c "drop table if exists _o_accounts, _o_metrics, _o_posts;
create table _o_accounts (id int, name text, niche text, tt text, ig text, yt text, image text, blog_id text);
create table _o_metrics  (account_id int, network text, metric text, day date, value float8);
create table _o_posts    (account_id int, network text, url text, kind text, published_at timestamp, caption text, image text,
                          views int, reach int, likes int, comments int, shares int, saves int);"

old -c "copy (select id, name, niche, tt, ig, yt, image, blog_id from accounts) to stdout" | new -c "copy _o_accounts from stdin"
old -c "copy (select account_id, network, metric, day, value from metrics) to stdout" | new -c "copy _o_metrics from stdin"
old -c "copy (select account_id, network, url, kind, published_at, caption, image, views, reach, likes, comments, shares, saves from posts) to stdout" | new -c "copy _o_posts from stdin"

new <<'SQL'
begin;
insert into clients (name, industry, image)
  select a.name, a.niche, a.image from _o_accounts a
   where not exists (select 1 from clients c where c.name = a.name);

-- One social account per network that has data. Handles come from what Metricool reported for the brand.
insert into social_accounts (client_id, network, handle, metricool_blog_id)
  select c.id, n.network,
         case n.network when 'tiktok' then a.tt when 'instagram' then a.ig when 'youtube' then a.yt end,
         a.blog_id
    from _o_accounts a
    join clients c on c.name = a.name
    join (select account_id, network from _o_metrics union select account_id, network from _o_posts) n on n.account_id = a.id
  on conflict (client_id, network) do update set handle = coalesce(excluded.handle, social_accounts.handle), metricool_blog_id = excluded.metricool_blog_id;

insert into daily_metrics (client_id, network, metric, day, value)
  select c.id, m.network, m.metric, m.day, m.value
    from _o_metrics m join _o_accounts a on a.id = m.account_id join clients c on c.name = a.name
  on conflict (client_id, network, metric, day) do update set value = excluded.value;

insert into posts (client_id, network, url, kind, published_at, caption, image, views, reach, likes, comments, shares, saves)
  select c.id, p.network, p.url, p.kind, p.published_at, p.caption, p.image, p.views, p.reach, p.likes, p.comments, p.shares, p.saves
    from _o_posts p join _o_accounts a on a.id = p.account_id join clients c on c.name = a.name
  on conflict (client_id, network, url) do update set kind=excluded.kind, published_at=excluded.published_at, caption=excluded.caption,
    image=excluded.image, views=excluded.views, reach=excluded.reach, likes=excluded.likes, comments=excluded.comments, shares=excluded.shares, saves=excluded.saves;

drop table _o_accounts, _o_metrics, _o_posts;
commit;
SQL

new -At -c "select (select count(*) from clients) clients, (select count(*) from social_accounts) accounts, (select count(*) from daily_metrics) metrics, (select count(*) from posts) posts"
