-- ملف ٢ من ٣ · هجرة المواقع المتعددة
-- شغّله مرة واحدة في Supabase ← SQL Editor بعد ما تاخد Backup وتشغّل ملف الفحص.
-- آمن للتكرار (idempotent): لو اتشغل تاني مش هيكسر حاجة.
-- ⚠️ بيستبدل سياسات RLS على جدول docs — احفظ السياسات القديمة من ملف الفحص الأول.

begin;

----------------------------------------------------------------------
-- 1) جدول المواقع
----------------------------------------------------------------------
create table if not exists public.sites(
  id          text primary key,                 -- كود قصير بالإنجليزي: west40, sadat45 ...
  name        text not null,                    -- الاسم اللي بيظهر للمستخدم
  active      boolean not null default true,
  sort        int not null default 100,
  created_at  timestamptz not null default now()
);

-- الموقع الحالي: كل الداتا الموجودة دلوقتي (الموظفين، التصاريح، السجلات، الإعدادات) بتروح له.
-- لو عايز تغيّر الاسم اللي بيظهر، غيّره هنا قبل ما تشغّل الملف — الكود 'west40' سيبه زي ما هو.
insert into public.sites(id,name,sort) values ('west40','Sawary West40',10)
on conflict (id) do update set name=excluded.name;

----------------------------------------------------------------------
-- 2) مواقع كل مستخدم + علم «كل المواقع» للإدارة العامة
----------------------------------------------------------------------
create table if not exists public.member_sites(
  user_id uuid not null references auth.users(id) on delete cascade,
  site    text not null references public.sites(id) on delete cascade,
  primary key(user_id, site)
);
create index if not exists member_sites_user_idx on public.member_sites(user_id);

alter table public.profiles add column if not exists all_sites boolean not null default false;

-- كل المستخدمين الحاليين ينضموا للموقع الحالي
insert into public.member_sites(user_id, site)
select p.user_id, 'west40' from public.profiles p
where p.user_id is not null
on conflict do nothing;

-- الأدمن الحاليين ياخدوا كل المواقع تلقائيًا
update public.profiles set all_sites=true where role='admin';

----------------------------------------------------------------------
-- 3) عمود الموقع على docs + مفتاح أساسي (site, col, id)
--    لازم الموقع يدخل في المفتاح عشان كل موقع يكون عنده settings/main خاص بيه
----------------------------------------------------------------------
alter table public.docs add column if not exists site text;
update public.docs set site='west40' where site is null;
alter table public.docs alter column site set default 'west40';
alter table public.docs alter column site set not null;

-- شيل المفتاح الأساسي القديم (أيًا كان اسمه) وحط الجديد
do $$
declare r record;
begin
  for r in
    select con.conname from pg_constraint con
    join pg_class c on c.oid=con.conrelid
    join pg_namespace n on n.oid=c.relnamespace
    where n.nspname='public' and c.relname='docs' and con.contype='p'
  loop
    execute format('alter table public.docs drop constraint %I', r.conname);
  end loop;
exception when others then
  raise notice 'تعذّر إسقاط المفتاح القديم: %', sqlerrm;
end $$;

do $$
begin
  if not exists (
    select 1 from pg_constraint con
    join pg_class c on c.oid=con.conrelid
    join pg_namespace n on n.oid=c.relnamespace
    where n.nspname='public' and c.relname='docs' and con.contype='p')
  then
    alter table public.docs add constraint docs_pkey primary key (site, col, id);
  end if;
end $$;

create index if not exists docs_site_col_idx on public.docs(site, col);
create index if not exists docs_site_updated_idx on public.docs(site, col, updated_at desc);

----------------------------------------------------------------------
-- 4) دوال الصلاحية
----------------------------------------------------------------------
create or replace function public.my_sites()
returns setof text
language sql stable security definer set search_path = public
as $$
  select s.id from public.sites s
   where s.active
     and exists (select 1 from public.profiles p
                  where p.user_id = auth.uid()
                    and coalesce(p.disabled,false) = false
                    and p.all_sites = true)
  union
  select ms.site from public.member_sites ms
   join public.profiles p on p.user_id = ms.user_id
   where ms.user_id = auth.uid() and coalesce(p.disabled,false) = false
$$;
grant execute on function public.my_sites() to authenticated;

----------------------------------------------------------------------
-- 5) RLS على docs — الموقع هو الحاجز، من السيرفر مش من المتصفح
----------------------------------------------------------------------
alter table public.docs enable row level security;

do $$ declare r record; begin
  for r in select policyname from pg_policies where schemaname='public' and tablename='docs' loop
    execute format('drop policy if exists %I on public.docs', r.policyname);
  end loop;
end $$;

create policy docs_site_select on public.docs for select to authenticated
  using (site in (select public.my_sites()));
create policy docs_site_insert on public.docs for insert to authenticated
  with check (site in (select public.my_sites()));
create policy docs_site_update on public.docs for update to authenticated
  using (site in (select public.my_sites()))
  with check (site in (select public.my_sites()));
create policy docs_site_delete on public.docs for delete to authenticated
  using (site in (select public.my_sites()));

----------------------------------------------------------------------
-- 6) RLS على sites و member_sites
----------------------------------------------------------------------
alter table public.sites enable row level security;
alter table public.member_sites enable row level security;

drop policy if exists sites_read on public.sites;
create policy sites_read on public.sites for select to authenticated
  using (id in (select public.my_sites()));

drop policy if exists sites_admin_write on public.sites;
create policy sites_admin_write on public.sites for all to authenticated
  using (exists (select 1 from public.profiles p where p.user_id=auth.uid() and p.role='admin' and coalesce(p.disabled,false)=false))
  with check (exists (select 1 from public.profiles p where p.user_id=auth.uid() and p.role='admin' and coalesce(p.disabled,false)=false));

drop policy if exists member_sites_self on public.member_sites;
create policy member_sites_self on public.member_sites for select to authenticated
  using (user_id = auth.uid());

drop policy if exists member_sites_admin on public.member_sites;
create policy member_sites_admin on public.member_sites for all to authenticated
  using (exists (select 1 from public.profiles p where p.user_id=auth.uid() and p.role='admin' and coalesce(p.disabled,false)=false))
  with check (exists (select 1 from public.profiles p where p.user_id=auth.uid() and p.role='admin' and coalesce(p.disabled,false)=false));

commit;
