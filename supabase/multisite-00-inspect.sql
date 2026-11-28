-- ملف ١ من ٣ · فحص قبل الهجرة — قراءة فقط، مش بيغيّر أي حاجة.
-- شغّل كل استعلام لوحده في Supabase ← SQL Editor، واحفظ النتايج عندك قبل ما تكمّل.

-- (1) شكل جدول docs الحالي
select column_name, data_type, is_nullable, column_default
from information_schema.columns
where table_schema='public' and table_name='docs' order by ordinal_position;

-- (2) المفتاح الأساسي والفهارس على docs  ← مهم جدًا، احفظ النتيجة
select con.conname, pg_get_constraintdef(con.oid) as definition
from pg_constraint con join pg_class c on c.oid=con.conrelid
join pg_namespace n on n.oid=c.relnamespace
where n.nspname='public' and c.relname='docs';

select indexname, indexdef from pg_indexes where schemaname='public' and tablename='docs';

-- (3) سياسات RLS الحالية على docs و profiles  ← احفظ النتيجة، الهجرة هتستبدل سياسات docs
select tablename, policyname, cmd, roles, qual as using_expr, with_check
from pg_policies where schemaname='public' and tablename in ('docs','profiles')
order by tablename, cmd, policyname;

-- (4) أعمدة profiles
select column_name, data_type from information_schema.columns
where table_schema='public' and table_name='profiles' order by ordinal_position;

-- (5) حجم البيانات الحالية لكل مجموعة
select col, count(*) as rows from public.docs group by col order by rows desc;

-- (6) الأدمن الحاليين (هياخدوا صلاحية كل المواقع)
select user_id, role, disabled from public.profiles where role='admin';
