-- ملف ٦ · مين يعدّل حساب مين — شغّله بعد 04
-- المشكلة: أدمن الموقع كان يقدر يعدّل أي حساب، بما فيها حساب المدير العام.
-- الحل: سياسات RESTRICTIVE على UPDATE و DELETE (بتضيّق ومابتلغيش الموجود).
-- آمن للتكرار.

begin;

create or replace function public.can_edit_profile(target uuid)
returns boolean
language sql stable security definer set search_path = public
as $$
  select
      public.is_global_admin()        -- المدير العام يعدّل أي حد
   or target = auth.uid()             -- وكل واحد يعدّل حسابه هو
   or (
        -- أدمن موقع: يعدّل بس حسابات مواقعه، ومايلمسش المدير العام
        exists (select 1 from public.profiles me
                 where me.user_id = auth.uid()
                   and me.role = 'admin'
                   and coalesce(me.disabled,false) = false)
        and not exists (select 1 from public.profiles t
                         where t.user_id = target and t.all_sites = true)
        and exists (select 1 from public.member_sites ms
                     where ms.user_id = target
                       and ms.site in (select public.my_sites()))
        and not exists (select 1 from public.member_sites ms
                         where ms.user_id = target
                           and ms.site not in (select public.my_sites()))
      )
$$;
grant execute on function public.can_edit_profile(uuid) to authenticated;

drop policy if exists profiles_write_scope on public.profiles;
create policy profiles_write_scope on public.profiles
  as restrictive for update to authenticated
  using (public.can_edit_profile(user_id))
  with check (public.can_edit_profile(user_id));

drop policy if exists profiles_delete_scope on public.profiles;
create policy profiles_delete_scope on public.profiles
  as restrictive for delete to authenticated
  using (public.can_edit_profile(user_id));

commit;

-- ملحوظة: إنشاء مستخدم جديد بيفضل للمدير العام وحده، لأن الحساب الجديد
-- بيتولد من غير مواقع فسياسة 04 بتمنع أدمن الموقع منه.
