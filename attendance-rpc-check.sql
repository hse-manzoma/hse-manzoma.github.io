/* ============================================================
   تشخيص: ليه «سجّل بدون موقع» بيرجّع
   "there is no unique or exclusion constraint matching the ON CONFLICT specification"
   شغّل الاستعلامين دول وابعتلي النتيجة.
   الاتنين قراءة بس — مابيغيّروش أي حاجة.
   ============================================================ */

-- 1) الكود الحالي لدالة تأكيد الحضور على السيرفر
select pg_get_functiondef(p.oid) as function_source
  from pg_proc p
  join pg_namespace n on n.oid = p.pronamespace
 where n.nspname = 'public'
   and p.proname = 'self_confirm_attendance';

-- 2) القيود الموجودة على جدول docs (عشان نعرف الـ ON CONFLICT الصح)
select con.conname as constraint_name,
       con.contype as type,          -- p = primary key, u = unique
       pg_get_constraintdef(con.oid) as definition
  from pg_constraint con
  join pg_class rel on rel.oid = con.conrelid
  join pg_namespace n on n.oid = rel.relnamespace
 where n.nspname = 'public'
   and rel.relname = 'docs'
   and con.contype in ('p','u')
 order by con.contype;
