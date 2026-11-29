/* ============================================================
   التنبيهات اليومية — جدولة على السيرفر (Supabase)
   الهدف: الإشعار يوصل الموبايل والجهاز نايم، والميعاد يتحكم فيه
   من المنظومة نفسها (مركز التنبيهات) مش من الكود.

   الطريقة: cron بيشتغل كل 5 دقايق، يقرا المواعيد من إعدادات
   المنظومة (settings.dailyRem)، ولو جه ميعاد سلوت يبعته مرة
   واحدة في اليوم.

   قبل ما تشغّل ده:
   1) على Supabase ← Edge Functions ← notify ← Secrets:
      ضيف CRON_SECRET بأي كلمة سر طويلة من عندك (احفظها).
   2) اعمل Deploy لنسخة notify الجديدة.
   ============================================================ */

-- ========== 1) الإضافات ==========
create extension if not exists pg_cron;
create extension if not exists pg_net;

-- ========== 2) جدول الإعدادات السرّية ==========
create table if not exists public.cron_cfg(
  k text primary key,
  v text not null
);
revoke all on public.cron_cfg from anon, authenticated;
alter table public.cron_cfg enable row level security;   -- مفيش policy = مفيش حد يقراه غير السيرفر

-- ========== 3) حط القيم بتاعتك هنا (الخطوة الوحيدة اللي بتتكتب باليد) ==========
-- بدّل الثلاثة دول بقيمك الحقيقية من Supabase ← Settings ← API
insert into public.cron_cfg(k,v) values
  ('notify_url' ,'https://dahpolyciepvshcdvzhp.supabase.co/functions/v1/notify'),
  ('anon_key'   ,'ضع_هنا_الـ_anon_public_key'),
  ('cron_secret','ضع_هنا_نفس_CRON_SECRET')
on conflict (k) do update set v = excluded.v;

-- ========== 4) سجل اللي اتبعت (علشان ميتبعتش مرتين في اليوم) ==========
create table if not exists public.daily_remind_log(
  slot  text not null,
  d_day date not null,
  at    timestamptz not null default now(),
  primary key (slot, d_day)
);
alter table public.daily_remind_log enable row level security;

-- ========== 5) الدالة ==========
create or replace function public.daily_remind_tick()
returns text
language plpgsql
security definer
set search_path = public
as $$
declare
  v_url text; v_key text; v_sec text;
  c_now timestamptz := now();
  c_min int;  c_wd text;  c_day date;
  v_set jsonb;
  s text;  d jsonb;  t_min int;  out_txt text := '';
begin
  select v into v_url from cron_cfg where k='notify_url';
  select v into v_key from cron_cfg where k='anon_key';
  select v into v_sec from cron_cfg where k='cron_secret';
  if v_url is null or v_url = '' then return 'no_url'; end if;
  if v_key is null or v_key like 'ضع_هنا%' then return 'cfg_missing: حط الـ anon_key والـ cron_secret في cron_cfg'; end if;

  c_min := extract(hour   from c_now at time zone 'Africa/Cairo')::int * 60
         + extract(minute from c_now at time zone 'Africa/Cairo')::int;
  c_wd  := trim(to_char(c_now at time zone 'Africa/Cairo','Dy'));
  c_day := (c_now at time zone 'Africa/Cairo')::date;

  -- إعدادات المنظومة (لو فيه أكتر من موقع بياخد أحدث واحد)
  select data->'dailyRem' into v_set
    from docs
   where col='settings' and id='main'
   order by updated_at desc nulls last
   limit 1;

  foreach s in array array['morning','break','end'] loop
    d := coalesce(v_set -> s, '{}'::jsonb);

    -- الميعاد الافتراضي: 7:45 / 12:55 / 15:00
    t_min := case s when 'morning' then 465 when 'break' then 775 else 900 end;
    if (d->>'t') ~ '^[0-9]{1,2}:[0-9]{2}$' then
      t_min := split_part(d->>'t',':',1)::int * 60 + split_part(d->>'t',':',2)::int;
    end if;

    if coalesce((d->>'on')::boolean, true) = false then
      continue;                                  -- موقوف من المنظومة
    end if;
    if c_wd = 'Fri' and coalesce((d->>'fri')::boolean, false) = false then
      continue;                                  -- الجمعة راحة
    end if;
    if c_min < t_min or c_min >= t_min + 5 then
      continue;                                  -- لسه مجاش ميعاده / فات
    end if;
    if exists (select 1 from daily_remind_log l where l.slot=s and l.d_day=c_day) then
      continue;                                  -- اتبعت خلاص النهارده
    end if;

    insert into daily_remind_log(slot,d_day) values (s,c_day) on conflict do nothing;

    perform net.http_post(
      url     := v_url,
      headers := jsonb_build_object(
                   'Content-Type','application/json',
                   'apikey', v_key,
                   'Authorization','Bearer '||v_key,
                   'x-cron-secret', v_sec),
      body    := jsonb_build_object('action','remind','slot',s)
    );
    out_txt := out_txt || s || ' ';
  end loop;

  return case when out_txt='' then 'nothing_due' else 'sent: '||out_txt end;
end $$;

revoke all on function public.daily_remind_tick() from anon, authenticated;

-- ========== 6) الجدولة: كل 5 دقايق ==========
select cron.unschedule('hse-daily-remind')
 where exists (select 1 from cron.job where jobname='hse-daily-remind');

select cron.schedule('hse-daily-remind','*/5 * * * *', $$select public.daily_remind_tick()$$);

-- ========== 7) تأكيد ==========
select jobid, jobname, schedule, active from cron.job where jobname='hse-daily-remind';
