-- HSE · thu thập số liệu nhiều cơ sở (nhập tay, CSV, IoT). CHƯA ÁP DỤNG lên Supabase — chạy sau khi được phê duyệt.
-- Chỉ tạo đối tượng tiền tố hse_; không đụng bảng của ứng dụng khác dùng chung dự án.

create table if not exists public.hse_facilities (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  name text not null check (char_length(name) between 2 and 200),
  address text not null default '',
  permit text not null default '',
  params jsonb not null default '{}'::jsonb,          -- tham số theo năm: { "2025": { efGrid, refrigerantKg, … } }
  created_at timestamptz not null default now()
);
create table if not exists public.hse_devices (
  id uuid primary key default gen_random_uuid(),
  facility_id uuid not null references public.hse_facilities(id) on delete cascade,
  metric text not null,
  name text not null,
  mode text not null check (mode in ('counter','delta','rate')),
  interval_min integer not null default 60 check (interval_min between 1 and 1440),
  protocol text not null default 'http' check (protocol in ('http','mqtt','modbus')),
  token_hash text not null,                           -- SHA-256 (hex) của token; token gốc chỉ hiện một lần khi tạo
  last_seen timestamptz,
  last_counter numeric,
  created_at timestamptz not null default now()
);
create table if not exists public.hse_readings (
  id bigint generated always as identity primary key,
  facility_id uuid not null references public.hse_facilities(id) on delete cascade,
  device_id uuid references public.hse_devices(id) on delete set null,
  metric text not null,
  period text,                                        -- 'YYYY-MM' (tháng) hoặc 'YYYY' (số năm) cho nhập tay/CSV
  ts timestamptz,                                     -- thời điểm đọc, dùng cho IoT
  value numeric not null,                             -- lượng tiêu thụ trong kỳ (IoT đã quy về delta)
  source text not null check (source in ('iot','manual','csv','import')),
  note text,
  created_at timestamptz not null default now(),
  check ((period is not null) or (ts is not null))
);
create unique index if not exists hse_readings_device_ts on public.hse_readings (device_id, ts);   -- NULL phân biệt nhau nên số đọc không thiết bị không xung đột; cần cho upsert onConflict
create unique index if not exists hse_readings_period on public.hse_readings (facility_id, metric, period, source);
create index if not exists hse_readings_fac_metric_ts on public.hse_readings (facility_id, metric, ts);

alter table public.hse_facilities enable row level security;
alter table public.hse_devices enable row level security;
alter table public.hse_readings enable row level security;

create policy hse_fac_owner on public.hse_facilities for all to authenticated using (owner_id = auth.uid()) with check (owner_id = auth.uid());
create policy hse_dev_owner on public.hse_devices for all to authenticated
  using (exists (select 1 from public.hse_facilities f where f.id = facility_id and f.owner_id = auth.uid()))
  with check (exists (select 1 from public.hse_facilities f where f.id = facility_id and f.owner_id = auth.uid()));
create policy hse_rd_select on public.hse_readings for select to authenticated
  using (exists (select 1 from public.hse_facilities f where f.id = facility_id and f.owner_id = auth.uid()));
-- Chủ cơ sở chỉ được ghi nhập tay/CSV/import; số đọc IoT chỉ do Edge Function (service role) ghi.
create policy hse_rd_write on public.hse_readings for insert to authenticated
  with check (source in ('manual','csv','import') and exists (select 1 from public.hse_facilities f where f.id = facility_id and f.owner_id = auth.uid()));
create policy hse_rd_update on public.hse_readings for update to authenticated
  using (source in ('manual','csv','import') and exists (select 1 from public.hse_facilities f where f.id = facility_id and f.owner_id = auth.uid()));
create policy hse_rd_delete on public.hse_readings for delete to authenticated
  using (source in ('manual','csv','import') and exists (select 1 from public.hse_facilities f where f.id = facility_id and f.owner_id = auth.uid()));

-- Tổng IoT theo tháng (security invoker: tuân RLS của người gọi).
create or replace function public.hse_monthly_iot(p_facility uuid, p_year integer)
returns table (metric text, period text, total numeric, n bigint, hours numeric)
language sql stable security invoker set search_path = public as $$
  select r.metric, to_char(r.ts at time zone 'Asia/Ho_Chi_Minh', 'YYYY-MM') as period, sum(r.value), count(*),
         sum(d.interval_min) / 60.0
  from public.hse_readings r join public.hse_devices d on d.id = r.device_id
  where r.facility_id = p_facility and r.source = 'iot'
    and r.ts >= make_timestamptz(p_year, 1, 1, 0, 0, 0, 'Asia/Ho_Chi_Minh') and r.ts < make_timestamptz(p_year + 1, 1, 1, 0, 0, 0, 'Asia/Ho_Chi_Minh')
  group by 1, 2 order by 1, 2;
$$;
revoke all on function public.hse_monthly_iot(uuid, integer) from public, anon;
grant execute on function public.hse_monthly_iot(uuid, integer) to authenticated;
