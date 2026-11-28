-- ملف ٥ · عزل حسابات المستخدمين بين المواقع — شغّله بعد 03
-- المشكلة: جدول profiles مش مربوط بموقع، فأي أدمن موقع كان بيشوف — ويقدر يعدّل —
--          حسابات كل المستخدمين في كل المواقع (أسماء، يوزرات، أرقام).
-- الحل: سياسة RESTRICTIVE بتتضاف فوق السياسات الموجودة (بتضيّق ومابتلغيش حاجة).
-- آمن للتكرار.

begin;

-- هل الحساب ده يخص موقع من مواقعي؟
create or replace function public.shares_site(target uuid)
returns boolean
language sql stable security definer set search_path = public
as $$
  select
       public.is_global_admin()                       -- المدير العام يشوف الكل
    or target = auth.uid()                            -- كل واحد يشوف حسابه هو
    or exists (select 1 from public.profiles p        -- وأصحاب «كل المواقع» ظاهرين للكل
                where p.user_id = target and p.all_sites = true)
    or exists (select 1 from public.member_sites ms   -- ومن بيشاركني موقع
                where ms.user_id = target
                  and ms.site in (select public.my_sites()))
$$;
grant execute on function public.shares_site(uuid) to authenticated;

-- سياسة مقيِّدة: بتتعمل AND مع أي سياسة موجودة، فمش هتكسر الصلاحيات الحالية
drop policy if exists profiles_site_scope on public.profiles;
create policy profiles_site_scope on public.profiles
  as restrictive for all to authenticated
  using (public.shares_site(user_id))
  with check (public.shares_site(user_id));

commit;

-- تحقق:
-- 1) بحسابك إنت (مدير عام): select count(*) from public.profiles;  ← العدد الكامل
-- 2) بحساب مدير موقع تاني: نفس الاستعلام لازم يرجّع مستخدمي موقعه بس
