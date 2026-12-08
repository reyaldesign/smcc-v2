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
