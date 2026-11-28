-- ملف ٣ من ٣ · مؤشرات المواقع للداش بورد العامة
-- شغّله بعد ملف السكيما. آمن للتكرار.
-- بيرجّع صف لكل موقع المستخدم مسموح له بيه — الحساب بيتم على السيرفر،
-- فالداش بورد بتنزّل صفوف قليلة بدل ما تنزّل داتا المواقع كلها.

create or replace function public.site_kpi()
returns table(
  site            text,
  name            text,
  employees       int,
  permits_open    int,
  permits_today   int,
  violations_30   int,
  actions_open    int,
  last_activity   timestamptz
)
language sql stable security definer set search_path = public
as $$
  with d as (select current_date as td)
  select
    s.id,
    s.name,
    (select count(*)::int from public.docs x, d
      where x.site=s.id and x.col='employees'
        and coalesce((x.data->>'active')::boolean, true) is true
        and coalesce(x.data#>>'{clearance,date}','') = ''
        and not jsonb_exists(x.data,'mpFlag')
        and coalesce(x.data->>'group','') <> 'visit'),
    (select count(*)::int from public.docs x
      where x.site=s.id and x.col='permits'
        and coalesce(x.data->>'status','') in ('open','approved')),
    (select count(*)::int from public.docs x, d
      where x.site=s.id and x.col='permits'
        and coalesce(x.data->>'startDate', x.data->>'date','') = to_char(d.td,'YYYY-MM-DD')),
    (select count(*)::int from public.docs x, d
      where x.site=s.id and x.col='records'
        and x.data->>'form' = 'F-HSE-07-01'
        and coalesce(x.data->>'date','') >= to_char(d.td - 30, 'YYYY-MM-DD')),
    (select count(*)::int from public.docs x
      where x.site=s.id and x.col='actions'
        and coalesce(x.data->>'status','open') not in ('done','closed')),
    (select max(x.updated_at) from public.docs x where x.site=s.id)
  from public.sites s
  where s.active and s.id in (select public.my_sites())
  order by s.sort, s.name;
$$;

grant execute on function public.site_kpi() to authenticated;

-- تجربة سريعة: لازم ترجّع صف للموقع الحالي بأرقام معقولة
-- select * from public.site_kpi();
