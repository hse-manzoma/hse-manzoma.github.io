/* ============================================================
   إصلاح وتفعيل التنبيهات اليومية — نسخة من غير أسرار تتكتب
   شغّل الملف ده كله مرة واحدة. مش محتاج تحط CRON_SECRET خالص.
   الحاجة الوحيدة اللي هتلزقها بإيدك: الـ anon public key
   (مفتاح عام، مش سري، وموجود أصلًا جوه index.html عندك).
   ============================================================ */

create extension if not exists pgcrypto;

-- 1) السر بيتولد لوحده هنا، ومحدش بيكتبه
insert into public.cron_cfg(k,v)
values ('cron_secret', encode(gen_random_bytes(24),'hex'))
on conflict (k) do update
  set v = case when public.cron_cfg.v like 'ضع_هنا%' or length(public.cron_cfg.v) < 20
               then excluded.v else public.cron_cfg.v end;

-- 2) الـ URL يتظبط لوحده
insert into public.cron_cfg(k,v)
values ('notify_url','https://dahpolyciepvshcdvzhp.supabase.co/functions/v1/notify')
on conflict (k) do update set v = excluded.v;

-- 3) تشخيص: ايه اللي ناقص بالظبط
select
  (select case when v like 'ضع_هنا%' then '❌ لسه محتاج الـ anon key'
               else '✔ تمام ('||length(v)||' حرف)' end
     from public.cron_cfg where k='anon_key')                as "المفتاح العام",
  (select '✔ اتولد لوحده ('||length(v)||' حرف)'
     from public.cron_cfg where k='cron_secret')             as "السر",
  (select case when active then '✔ شغّال' else '❌ موقوف' end
     from cron.job where jobname='hse-daily-remind')         as "الجدولة",
  (select count(*)::text from public.daily_remind_log)       as "اتبعت قبل كده";
