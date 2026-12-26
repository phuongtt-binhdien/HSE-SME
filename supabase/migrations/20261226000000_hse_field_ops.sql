-- HSE Bình Điền · theo dõi hiện trường dùng chung cho nhà máy: thành viên & vai trò, sổ ghi (an toàn, an ninh, PCCC, môi trường),
-- ảnh hiện trường, tài liệu dùng chung, nhật ký thay đổi. Chỉ tạo đối tượng tiền tố hse_; cần chạy sau 20261121000000_hse_accounts_credits.sql.
-- Bảng bật RLS và KHÔNG có policy: trình duyệt chỉ đọc/ghi qua các hàm security definer bên dưới (kiểm tra vai trò, phiên bản, trạng thái).

create table if not exists public.hse_members (
  user_id uuid primary key references auth.users(id) on delete cascade,
  role text not null check (role in ('viewer', 'guard', 'staff', 'hse', 'manager')),
  dept text not null default '', active boolean not null default true,
  updated_by uuid, updated_at timestamptz not null default now());
create sequence if not exists public.hse_rev_seq;
create table if not exists public.hse_records (
  id uuid primary key,                                   -- do thiết bị sinh, để ghi ngoại tuyến và gửi lại an toàn
  kind text not null, code text not null unique, status text not null, data jsonb not null,
  version integer not null default 1, rev bigint not null,
  created_by uuid, created_name text not null default '', created_at timestamptz not null default now(),
  updated_by uuid, updated_name text not null default '', updated_at timestamptz not null default now(),
  decided_by uuid, decided_name text, decided_at timestamptz,   -- người duyệt/đóng: máy chủ ghi, thiết bị không gửi được
  deleted boolean not null default false);
create index if not exists hse_records_rev on public.hse_records (rev);
create table if not exists public.hse_record_log (
  id bigint generated always as identity primary key, record_id uuid not null, version integer not null, action text not null,
  status text not null, data jsonb not null, by_user uuid, by_name text not null default '', at timestamptz not null default now());
create index if not exists hse_record_log_rec on public.hse_record_log (record_id, id);
create table if not exists public.hse_counters (prefix text primary key, n integer not null);
create table if not exists public.hse_photos (
  id uuid primary key, record_id uuid not null references public.hse_records(id) on delete cascade,
  data text not null, created_by uuid, created_at timestamptz not null default now());
create index if not exists hse_photos_rec on public.hse_photos (record_id);
create table if not exists public.hse_docs (
  key text primary key, value jsonb not null, version integer not null default 1, updated_by uuid, updated_at timestamptz not null default now());

do $$ declare t text; begin
  foreach t in array array['hse_members', 'hse_records', 'hse_record_log', 'hse_counters', 'hse_photos', 'hse_docs'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('revoke all on public.%I from public, anon, authenticated', t);
  end loop;
  revoke all on sequence public.hse_rev_seq from public, anon, authenticated;
end $$;

-- ── Vai trò ──────────────────────────────────────────────────────────────────
create or replace function public.hse_role() returns text language sql stable security definer set search_path = public, auth as $$
  select coalesce((select role from public.hse_members where user_id = auth.uid() and active),
                  case when exists (select 1 from public.hse_admins where user_id = auth.uid()) then 'manager' end) $$;
create or replace function public.hse_uname() returns text language sql stable security definer set search_path = public, auth as $$
  select coalesce((select nullif(full_name, '') from public.hse_profiles where user_id = auth.uid()), (select email from auth.users where id = auth.uid()), '') $$;
create or replace function public.hse_can_read(p_role text, p_kind text, p_owner uuid) returns boolean language sql stable set search_path = public, auth as $$
  select p_role is not null and (p_role <> 'guard' or p_owner = auth.uid() or p_kind in ('gate', 'patrol', 'contractor', 'ptw', 'fireasset')) $$;
create or replace function public.hse_can_write(p_role text, p_kind text) returns boolean language sql immutable as $$
  select case when p_role in ('hse', 'manager') then true
              when p_role = 'guard' then p_kind in ('gate', 'patrol', 'incident')
              when p_role = 'staff' then p_kind in ('incident', 'inspection', 'action', 'ptw', 'form')
              else false end $$;

create or replace function public.hse_me() returns jsonb language plpgsql stable security definer set search_path = public, auth as $$
declare uid uuid := auth.uid(); r jsonb;
begin
  if uid is null then raise exception 'NOT_AUTHENTICATED'; end if;
  select jsonb_build_object(
    'user_id', uid,
    'email', (select email from auth.users where id = uid),
    'profile', (select to_jsonb(p) from public.hse_profiles p where p.user_id = uid),
    'balance', coalesce((select balance from public.hse_wallets where user_id = uid), 0),
    'is_admin', exists (select 1 from public.hse_admins where user_id = uid),
    'role', public.hse_role(),
    'passes', coalesce((select jsonb_agg(jsonb_build_object('service_key', service_key, 'expires_at', expires_at)) from
                (select distinct on (service_key) service_key, expires_at from public.hse_passes where user_id = uid and expires_at > now() order by service_key, expires_at desc) q), '[]'::jsonb),
    'induction', (select to_jsonb(i) from public.hse_inductions i where i.user_id = uid and i.expires_at > now())
  ) into r;
  return r;
end $$;

create or replace function public.hse_admin_members() returns table (user_id uuid, email text, full_name text, phone text, company text, role text, dept text, active boolean)
language plpgsql stable security definer set search_path = public, auth as $$
begin
  if not public.hse_is_admin() then raise exception 'FORBIDDEN'; end if;
  return query select p.user_id, u.email::text, p.full_name, p.phone, p.company, m.role, coalesce(m.dept, ''), coalesce(m.active, false)
    from public.hse_profiles p join auth.users u on u.id = p.user_id left join public.hse_members m on m.user_id = p.user_id order by (m.role is null) desc, p.full_name limit 1000;
end $$;
create or replace function public.hse_admin_set_member(p_user uuid, p_role text, p_dept text default '') returns void language plpgsql security definer set search_path = public, auth as $$
begin
  if not public.hse_is_admin() then raise exception 'FORBIDDEN'; end if;
  if coalesce(p_role, '') = '' then update public.hse_members set active = false, updated_by = auth.uid(), updated_at = now() where user_id = p_user; return; end if;
  insert into public.hse_members (user_id, role, dept, active, updated_by) values (p_user, p_role, left(coalesce(p_dept, ''), 120), true, auth.uid())
    on conflict (user_id) do update set role = excluded.role, dept = excluded.dept, active = true, updated_by = excluded.updated_by, updated_at = now();
end $$;

-- ── Sổ ghi ──────────────────────────────────────────────────────────────────
create or replace function public.hse_kind_prefix(p_kind text) returns text language sql immutable as $$
  select case p_kind when 'incident' then 'SC' when 'action' then 'KP' when 'inspection' then 'KT' when 'ptw' then 'GP' when 'contractor' then 'NT'
    when 'gate' then 'RV' when 'patrol' then 'TT' when 'fireasset' then 'PC' when 'drill' then 'DT' when 'form' then 'BM' end $$;
create or replace function public.hse_status_ok(p_kind text, p_status text) returns boolean language sql immutable as $$
  select case p_kind when 'incident' then p_status in ('open', 'investigating', 'closed') when 'action' then p_status in ('open', 'done', 'closed')
    when 'inspection' then p_status in ('done') when 'ptw' then p_status in ('requested', 'approved', 'rejected', 'closed')
    when 'contractor' then p_status in ('active', 'blocked') when 'gate' then p_status in ('inside', 'left') when 'patrol' then p_status in ('done')
    when 'fireasset' then p_status in ('ok', 'fault', 'retired') when 'drill' then p_status in ('planned', 'done') when 'form' then p_status in ('done') else false end $$;

create or replace function public.hse_rec_json(r public.hse_records) returns jsonb language sql stable as $$
  select jsonb_build_object('id', r.id, 'kind', r.kind, 'code', r.code, 'status', r.status, 'data', r.data, 'version', r.version, 'rev', r.rev,
    'created_by', r.created_by, 'created_name', r.created_name, 'created_at', r.created_at, 'updated_name', r.updated_name, 'updated_at', r.updated_at,
    'decided_name', r.decided_name, 'decided_at', r.decided_at, 'deleted', r.deleted) $$;

-- Ghi một bản ghi. p_base = 0: tạo mới; > 0: sửa trên phiên bản đã thấy. Gửi lại cùng nội dung (mất phản hồi) trả về bản đã có, không tạo trùng.
create or replace function public.hse_rec_save(p_id uuid, p_kind text, p_status text, p_data jsonb, p_base integer) returns jsonb
language plpgsql security definer set search_path = public, auth as $$
declare uid uuid := auth.uid(); rl text := public.hse_role(); who text := public.hse_uname(); o public.hse_records; r public.hse_records; px text; k integer; boss boolean; decides boolean;
begin
  if uid is null then raise exception 'NOT_AUTHENTICATED'; end if;
  if not public.hse_can_write(rl, p_kind) then raise exception 'FORBIDDEN'; end if;
  if p_data is null or jsonb_typeof(p_data) <> 'object' or length(p_data::text) > 65536 or not coalesce(public.hse_status_ok(p_kind, p_status), false) then raise exception 'INVALID_RECORD'; end if;
  boss := rl in ('hse', 'manager');
  perform pg_advisory_xact_lock(872301);                 -- tuần tự hóa: số rev tăng đúng thứ tự commit nên máy khác không bỏ sót thay đổi
  select * into o from public.hse_records where id = p_id;
  if p_base = 0 then
    if found then
      if o.created_by = uid and o.kind = p_kind and o.data = p_data and o.status = p_status then return public.hse_rec_json(o); end if;
      raise exception 'CONFLICT';
    end if;
    if p_kind = 'ptw' and p_status <> 'requested' then raise exception 'NEEDS_APPROVAL'; end if;
    if p_kind in ('incident', 'action') and p_status <> 'open' and not boss then raise exception 'FORBIDDEN'; end if;
    px := public.hse_kind_prefix(p_kind) || '-' || to_char(now() at time zone 'Asia/Ho_Chi_Minh', 'YYYY');
    insert into public.hse_counters (prefix, n) values (px, 1) on conflict (prefix) do update set n = public.hse_counters.n + 1 returning n into k;
    insert into public.hse_records (id, kind, code, status, data, rev, created_by, created_name, updated_by, updated_name)
      values (p_id, p_kind, px || '-' || lpad(k::text, greatest(4, length(k::text)), '0'), p_status, p_data, nextval('public.hse_rev_seq'), uid, who, uid, who) returning * into r;
  else
    if not found or o.deleted then raise exception 'NOT_FOUND'; end if;
    if o.kind <> p_kind then raise exception 'INVALID_RECORD'; end if;
    if o.version <> p_base then
      if o.updated_by = uid and o.data = p_data and o.status = p_status then return public.hse_rec_json(o); end if;
      raise exception 'CONFLICT';
    end if;
    if p_kind = 'ptw' then
      if o.status in ('rejected', 'closed') then raise exception 'LOCKED'; end if;
      if p_status in ('approved', 'rejected') and o.status = 'requested' then
        if not boss then raise exception 'FORBIDDEN'; end if;
        if o.created_by = uid then raise exception 'SELF_APPROVAL'; end if;
        if o.data <> p_data - 'decision_note' then raise exception 'LOCKED'; end if;      -- duyệt đúng nội dung đã xin
      elsif o.status = 'approved' then
        if p_status not in ('approved', 'closed') or (o.data - 'close_note') <> (p_data - 'close_note') then raise exception 'LOCKED'; end if;
        if not boss and o.created_by <> uid then raise exception 'FORBIDDEN'; end if;
      elsif p_status = 'closed' then                     -- rút đề nghị khi chưa duyệt
        if not boss and o.created_by <> uid then raise exception 'FORBIDDEN'; end if;
      elsif o.created_by <> uid then raise exception 'FORBIDDEN';    -- chỉ người xin được sửa nội dung chờ duyệt
      end if;
    elsif not boss then
      if p_kind in ('incident', 'action') and (p_status = 'closed' or o.status = 'closed') then raise exception 'FORBIDDEN'; end if;
      if p_kind = 'action' and o.created_by <> uid then
        if (o.data - array['result', 'done_date']) <> (p_data - array['result', 'done_date']) then raise exception 'FORBIDDEN'; end if;   -- người khác chỉ báo kết quả thực hiện
      elsif p_kind <> 'gate' and o.created_by <> uid then raise exception 'FORBIDDEN';    -- cổng: ca sau ghi giờ ra cho lượt vào của ca trước
      end if;
    end if;
    decides := o.status <> p_status and p_status in ('approved', 'rejected', 'closed');
    update public.hse_records set status = p_status, data = p_data, version = version + 1, rev = nextval('public.hse_rev_seq'), updated_by = uid, updated_name = who, updated_at = now(),
        decided_by = case when decides and not (p_kind = 'ptw' and p_status = 'closed') then uid else decided_by end,
        decided_name = case when decides and not (p_kind = 'ptw' and p_status = 'closed') then who else decided_name end,
        decided_at = case when decides and not (p_kind = 'ptw' and p_status = 'closed') then now() else decided_at end
      where id = p_id returning * into r;
  end if;
  insert into public.hse_record_log (record_id, version, action, status, data, by_user, by_name) values (r.id, r.version, case when p_base = 0 then 'create' else 'update' end, r.status, r.data, uid, who);
  return public.hse_rec_json(r);
end $$;

create or replace function public.hse_rec_delete(p_id uuid, p_reason text) returns jsonb language plpgsql security definer set search_path = public, auth as $$
declare r public.hse_records; who text := public.hse_uname();
begin
  if coalesce(public.hse_role(), '') not in ('hse', 'manager') then raise exception 'FORBIDDEN'; end if;
  if coalesce(trim(p_reason), '') = '' then raise exception 'REASON_REQUIRED'; end if;
  perform pg_advisory_xact_lock(872301);
  update public.hse_records set deleted = true, version = version + 1, rev = nextval('public.hse_rev_seq'), updated_by = auth.uid(), updated_name = who, updated_at = now() where id = p_id and not deleted returning * into r;
  if not found then select * into r from public.hse_records where id = p_id; if not found then raise exception 'NOT_FOUND'; end if; return public.hse_rec_json(r); end if;
  insert into public.hse_record_log (record_id, version, action, status, data, by_user, by_name) values (r.id, r.version, 'delete: ' || left(p_reason, 300), r.status, r.data, auth.uid(), who);
  return public.hse_rec_json(r);
end $$;

-- Lấy thay đổi sau p_since. Lần tải đầu bỏ các bản ghi đã xong quá 400 ngày để máy điện thoại nhẹ (dữ liệu vẫn còn trên máy chủ).
create or replace function public.hse_rec_pull(p_since bigint, p_limit integer default 500) returns jsonb language plpgsql stable security definer set search_path = public, auth as $$
declare rl text := public.hse_role(); lim integer := least(greatest(coalesce(p_limit, 500), 1), 1000); rows jsonb; mx bigint; cnt integer;
begin
  if rl is null then raise exception 'NOT_MEMBER'; end if;
  with q as (select r from public.hse_records r where r.rev > coalesce(p_since, 0)
      and (r.updated_at > now() - interval '400 days' or r.kind in ('fireasset', 'contractor') or r.status in ('open', 'investigating', 'requested', 'approved', 'inside'))
      order by r.rev limit lim)
  select coalesce(jsonb_agg(public.hse_rec_json(q.r) order by (q.r).rev) filter (where public.hse_can_read(rl, (q.r).kind, (q.r).created_by)), '[]'::jsonb), max((q.r).rev), count(*) into rows, mx, cnt from q;
  return jsonb_build_object('rows', rows, 'cursor', coalesce(mx, p_since, 0), 'more', cnt = lim);
end $$;
create or replace function public.hse_rec_history(p_id uuid) returns jsonb language plpgsql stable security definer set search_path = public, auth as $$
begin
  if coalesce(public.hse_role(), '') not in ('hse', 'manager') then raise exception 'FORBIDDEN'; end if;
  return coalesce((select jsonb_agg(jsonb_build_object('version', version, 'action', action, 'status', status, 'data', data, 'by', by_name, 'at', at) order by id desc) from public.hse_record_log where record_id = p_id), '[]'::jsonb);
end $$;

-- ── Ảnh hiện trường (JPEG đã nén trên máy, ≤ 400 KB) ──────────────────────────
create or replace function public.hse_photo_save(p_id uuid, p_record uuid, p_data text) returns void language plpgsql security definer set search_path = public, auth as $$
declare r public.hse_records;
begin
  select * into r from public.hse_records where id = p_record and not deleted;
  if not found then raise exception 'NOT_FOUND'; end if;
  if not public.hse_can_write(public.hse_role(), r.kind) or not public.hse_can_read(public.hse_role(), r.kind, r.created_by) then raise exception 'FORBIDDEN'; end if;
  if exists (select 1 from public.hse_photos where id = p_id) then return; end if;
  if length(p_data) > 400000 or p_data !~ '^data:image/jpeg;base64,[A-Za-z0-9+/]+=*$' or (select count(*) from public.hse_photos where record_id = p_record) >= 10 then raise exception 'INVALID_PHOTO'; end if;
  insert into public.hse_photos (id, record_id, data, created_by) values (p_id, p_record, p_data, auth.uid());
end $$;
create or replace function public.hse_photo_list(p_record uuid) returns jsonb language plpgsql stable security definer set search_path = public, auth as $$
declare r public.hse_records;
begin
  select * into r from public.hse_records where id = p_record;
  if not found or not coalesce(public.hse_can_read(public.hse_role(), r.kind, r.created_by), false) then raise exception 'FORBIDDEN'; end if;
  return coalesce((select jsonb_agg(jsonb_build_object('id', id, 'data', data, 'at', created_at) order by created_at) from public.hse_photos where record_id = p_record), '[]'::jsonb);
end $$;

-- ── Tài liệu dùng chung (số liệu nhập của các tab báo cáo) ─────────────────────
create or replace function public.hse_doc_pull() returns jsonb language plpgsql stable security definer set search_path = public, auth as $$
begin
  if coalesce(public.hse_role(), 'guard') = 'guard' then raise exception 'NOT_MEMBER'; end if;
  return coalesce((select jsonb_agg(jsonb_build_object('key', key, 'value', value, 'version', version)) from public.hse_docs), '[]'::jsonb);
end $$;
create or replace function public.hse_doc_save(p_key text, p_value jsonb, p_base integer) returns integer language plpgsql security definer set search_path = public, auth as $$
declare v integer; cur public.hse_docs;
begin
  if coalesce(public.hse_role(), '') not in ('hse', 'manager') then raise exception 'FORBIDDEN'; end if;
  if p_key !~ '^hse[-_a-z0-9]{1,60}$' or p_value is null or length(p_value::text) > 2000000 then raise exception 'INVALID_RECORD'; end if;
  perform pg_advisory_xact_lock(872302);
  select * into cur from public.hse_docs where key = p_key;
  if found and cur.value = p_value then return cur.version; end if;
  if coalesce(cur.version, 0) <> p_base then raise exception 'CONFLICT'; end if;
  insert into public.hse_docs (key, value, updated_by) values (p_key, p_value, auth.uid())
    on conflict (key) do update set value = excluded.value, version = public.hse_docs.version + 1, updated_by = excluded.updated_by, updated_at = now() returning version into v;
  return v;
end $$;

-- Quyền gọi: đóng tất cả với công chúng; chỉ mở các hàm giao diện cần cho người đã đăng nhập.
do $$ declare f text; begin
  foreach f in array array['hse_role()', 'hse_uname()', 'hse_can_read(text, text, uuid)', 'hse_can_write(text, text)', 'hse_kind_prefix(text)', 'hse_status_ok(text, text)', 'hse_rec_json(public.hse_records)'] loop
    execute format('revoke all on function public.%s from public, anon, authenticated', f);
  end loop;
  foreach f in array array['hse_me()', 'hse_admin_members()', 'hse_admin_set_member(uuid, text, text)', 'hse_rec_save(uuid, text, text, jsonb, integer)', 'hse_rec_delete(uuid, text)',
    'hse_rec_pull(bigint, integer)', 'hse_rec_history(uuid)', 'hse_photo_save(uuid, uuid, text)', 'hse_photo_list(uuid)', 'hse_doc_pull()', 'hse_doc_save(text, jsonb, integer)'] loop
    execute format('revoke all on function public.%s from public, anon', f);
    execute format('grant execute on function public.%s to authenticated', f);
  end loop;
end $$;

-- Quyền bảng cho các bảng của migration đầu mà giao diện đọc trực tiếp (dự án Supabase mới không tự cấp). Hàng nào thấy/sửa được vẫn do RLS quyết định.
grant select on public.hse_settings, public.hse_packages, public.hse_services, public.hse_topups, public.hse_ledger, public.hse_codes, public.hse_induction_questions to authenticated;
grant insert, update on public.hse_settings to authenticated;
grant update on public.hse_services to authenticated;
