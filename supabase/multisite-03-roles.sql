-- ملف ٤ · صلاحيات المواقع — شغّله بعد 01 و 02
-- الهدف: مدير موقع يشوف موقعه بس، ومايقدرش يضيف نفسه لموقع تاني.
-- آمن للتكرار.

begin;

-- مدير عام = أدمن + all_sites
create or replace function public.is_global_admin()
returns boolean
language sql stable security definer set search_path = public
as $$
  select exists (select 1 from public.profiles p
                  where p.user_id = auth.uid()
                    and coalesce(p.disabled,false) = false
                    and p.role = 'admin'
                    and p.all_sites = true)
$$;
grant execute on function public.is_global_admin() to authenticated;

-- جدول المواقع: الكل يقرا مواقعه، والمدير العام وحده اللي يضيف/يعدّل
drop policy if exists sites_read on public.sites;
create policy sites_read on public.sites for select to authenticated
  using (id in (select public.my_sites()));

drop policy if exists sites_admin_write on public.sites;
drop policy if exists sites_global_write on public.sites;
create policy sites_global_write on public.sites for all to authenticated
  using (public.is_global_admin()) with check (public.is_global_admin());

-- عضويات المواقع: المستخدم يشوف عضوياته هو بس، والمدير العام يشوف ويعدّل الكل
drop policy if exists member_sites_self on public.member_sites;
drop policy if exists member_sites_admin on public.member_sites;
drop policy if exists member_sites_read on public.member_sites;
drop policy if exists member_sites_global_write on public.member_sites;

create policy member_sites_read on public.member_sites for select to authenticated
  using (user_id = auth.uid() or public.is_global_admin());

create policy member_sites_global_write on public.member_sites for all to authenticated
  using (public.is_global_admin()) with check (public.is_global_admin());

-- علم «كل المواقع» ما يتغيّرش إلا من المدير العام
create or replace function public.guard_all_sites()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if (coalesce(new.all_sites,false) is distinct from coalesce(old.all_sites,false))
     and not public.is_global_admin() then
    raise exception 'تغيير «كل المواقع» للمدير العام فقط';
  end if;
  return new;
end $$;

drop trigger if exists profiles_guard_all_sites on public.profiles;
create trigger profiles_guard_all_sites before update on public.profiles
  for each row execute function public.guard_all_sites();

commit;

-- تحقق: لازم ترجّع true لحسابك إنت
-- select public.is_global_admin();
