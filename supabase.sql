-- מנדו בר: סכמה ל-Supabase. להריץ פעם אחת ב-SQL Editor של הפרויקט (New query → להדביק הכל → Run).
-- גולשים קוראים תפריט, מיקסרים, הגדרות והזמנות (בלי מידע אישי). כל שינוי עובר בפונקציות שבודקות מחיר, מלאי ו-PIN בשרת.

create extension if not exists pgcrypto;

create table if not exists products (
  id text primary key, name text not null, cat text not null default 'אחר',
  price numeric not null check (price >= 0), stock int not null default 0 check (stock >= 0),
  mix boolean not null default false, hide boolean not null default false, sort int not null default 0);
alter table products add column if not exists cup text check (cup in ('shot','cold','hot','bowl_s','bowl_l'));
-- כוסות וקערות חד״פ (bowl_s קטנה, bowl_l גדולה): מלאי ציבורי, עלות ליחידה פרטית ב-secrets.data.cupCosts
create table if not exists cups (id text primary key check (id in ('shot','cold','hot','bowl_s','bowl_l')), name text not null,
  stock int not null default 0 check (stock >= 0), sort int not null default 0);
-- שתייה קלה: משקה שמקושר למיקסר (zsrc). המלאי שלו הוא המלאי של המיקסר
alter table products add column if not exists zsrc text;
create table if not exists mixers (
  id text primary key, name text not null, stock int not null default 0 check (stock >= 0),
  hide boolean not null default false, sort int not null default 0);
create table if not exists settings (
  id int primary key default 1 check (id = 1), is_open boolean not null default true,
  bit_phone text not null default '', bit_link text not null default '');
create table if not exists secrets (id int primary key default 1 check (id = 1), pin text not null, data jsonb not null default '{}');
create table if not exists pin_fails (ts timestamptz not null default now());
create sequence if not exists order_no_seq start 101 minvalue 1;
create table if not exists orders (
  id uuid primary key default gen_random_uuid(),
  number int not null default nextval('order_no_seq'),
  items jsonb not null, total numeric not null,
  requested_method text not null check (requested_method in ('cash','bit')),
  paid_method text check (paid_method in ('cash','bit')),
  created_at timestamptz not null default now(), paid_at timestamptz, served_at timestamptz, cancelled_at timestamptz);

alter table products enable row level security;
alter table mixers enable row level security;
alter table settings enable row level security;
alter table secrets enable row level security;
alter table pin_fails enable row level security;
alter table orders enable row level security;
alter table cups enable row level security;
drop policy if exists r on products; create policy r on products for select using (true);
drop policy if exists r on mixers;   create policy r on mixers   for select using (true);
drop policy if exists r on settings; create policy r on settings for select using (true);
drop policy if exists r on orders;   create policy r on orders   for select using (true);
drop policy if exists r on cups;     create policy r on cups     for select using (true);
-- secrets / pin_fails: בלי מדיניות = אין גישה מבחוץ. עלויות ומחשבון רווח נשמרים ב-secrets.data.

insert into settings (id) values (1) on conflict do nothing;
insert into secrets (id, pin, data) values (1, '1912',
  '{"costs":{"gs":5,"mk":9,"sg":5.4,"mv":4.4,"mg":6.9,"ma":5,"mj":9,"mc":8.1,"cv":2.7,"cg":2.7,"ca":2.7,"cj":2.7,"cc":2.7,"nn":3,"np":2.5},"cupCosts":{"shot":0.13,"cold":0.2,"bowl_s":0.3,"bowl_l":0.6},"mixCosts":{"z0":1,"z1":1,"z2":0.5,"z3":1,"z4":1.5,"z5":1.8,"z6":1.2},"calc":{"vat":18,"share":20,"staff":800,"proj":300,"mode":"proj"}}')
  on conflict do nothing;  -- PIN ברירת מחדל 1912: להחליף ממסך הניהול מיד
insert into products (id, name, cat, price, stock, mix, sort) values
  ('gs','גולדסטאר','בירות',18,54,false,1), ('mk','מלכה','בירות',22,36,false,2), ('sg','סנגריה מלבק','סנגריה',26,38,false,3),
  ('mv','וודקה','מיקסים',30,35,true,4), ('mg','ג׳ין','מיקסים',30,23,true,5), ('ma','ערק','מיקסים',30,33,true,6),
  ('mj','ג׳ים בים','מיקסים',30,25,true,7), ('mc','קמפרי','מיקסים',30,8,true,8),
  ('cv','צ׳ייסר וודקה','צ׳ייסרים',12,13,false,9), ('cg','צ׳ייסר ג׳ין','צ׳ייסרים',12,8,false,10), ('ca','צ׳ייסר ערק','צ׳ייסרים',12,12,false,11)
on conflict (id) do nothing;
-- צ׳ייסר לכל משקה חריף במיקס. 45 צ׳ייסרים סה״כ, מחולקים לפי מלאי המיקסים
insert into products (id, name, cat, price, stock, mix, sort, cup) values
  ('cj','צ׳ייסר ג׳ים בים','צ׳ייסרים',12,9,false,11,'shot'), ('cc','צ׳ייסר קמפרי','צ׳ייסרים',12,3,false,11,'shot')
on conflict (id) do nothing;
insert into mixers (id, name, stock, sort) values
  ('z0','קולה',30,0), ('z1','זירו',30,1), ('z2','סודה',30,2), ('z3','טוניק',30,3), ('z4','מיץ תפוזים',50,4), ('z5','חמוציות',30,5), ('z6','לימונדה',30,6)
on conflict (id) do nothing;
insert into cups (id, name, stock, sort) values ('shot','צ׳ייסר',45,1), ('cold','קר',300,2), ('hot','חם',0,3),
  ('bowl_s','קערה קטנה',45,4), ('bowl_l','קערה גדולה',25,5) on conflict (id) do nothing;
update products set cup = 'cold' where id in ('gs','mk','mv','mg','ma','mj','mc') and cup is null;
update products set cup = 'hot' where id = 'sg' and cup is null;  -- סנגריה חמה
update products set cup = 'shot' where id in ('cv','cg','ca') and cup is null;
-- יין לכוס: 5 כוסות מבקבוק
insert into products (id, name, cat, price, stock, mix, sort, cup) values
  ('ww','יין לבן סידד','יין',25,15,false,3,'cold'), ('wr','יין אדום מלבק','יין',25,15,false,3,'cold')
on conflict (id) do nothing;
-- אוכל: בקערה חד״פ, בלי מיקסר
insert into products (id, name, cat, price, stock, mix, sort) values
  ('nn','נאצ׳וס','מנצ׳יז',10,25,false,40), ('np','פיצוחי מנצ׳יז','מנצ׳יז',8,25,false,41)
on conflict (id) do nothing;
update products set cup = 'bowl_l' where id = 'nn' and cup is null;
update products set cup = 'bowl_s' where id = 'np' and cup is null;
-- שתייה קלה: שורה לכל מיקסר, 8 ₪, כוס קרה
insert into products (id, name, cat, price, stock, mix, sort, cup, zsrc)
  select 's_' || z.id, z.name, 'שתייה קלה', 8, 0, false, 20 + z.sort, 'cold', z.id from mixers z
on conflict (id) do nothing;

-- בקבוקים משותפים: מיקס (60 מ״ל) וצ׳ייסר (30 מ״ל) של אותו אלכוהול יורדים מאותו מאגר במ״ל
create table if not exists spirits (id text primary key, name text not null, ml int not null default 0 check (ml >= 0), sort int not null default 0);
alter table spirits enable row level security;
drop policy if exists r on spirits; create policy r on spirits for select using (true);
alter table products add column if not exists src text;
alter table products add column if not exists ml int;
insert into spirits (id, name, ml, sort) values ('vodka','וודקה',0,1), ('gin','ג׳ין',0,2), ('arak','ערק',0,3), ('jim','ג׳ים בים',0,4), ('campari','קמפרי',0,5)
on conflict (id) do nothing;
update spirits s set ml = i.ml from (
  select l.src, sum(p.stock * l.ml) ml from (values ('mv','vodka',60),('cv','vodka',30),('mg','gin',60),('cg','gin',30),('ma','arak',60),('ca','arak',30),
    ('mj','jim',60),('cj','jim',30),('mc','campari',60),('cc','campari',30)) l(pid, src, ml)
  join products p on p.id = l.pid and p.src is null group by 1) i
where s.id = i.src;
update products p set src = l.src, ml = l.ml from (values ('mv','vodka',60),('cv','vodka',30),('mg','gin',60),('cg','gin',30),('ma','arak',60),('ca','arak',30),
    ('mj','jim',60),('cj','jim',30),('mc','campari',60),('cc','campari',30)) l(pid, src, ml)
where p.id = l.pid and p.src is null;

-- ---------- עזרים פנימיים ----------
create or replace function _pin_ok(p_pin text) returns boolean language plpgsql security definer set search_path = public as $$
begin
  if (select count(*) from pin_fails where ts > now() - interval '10 minutes') >= 20 then return false; end if;
  if exists (select 1 from secrets where id = 1 and pin = p_pin) then return true; end if;
  insert into pin_fails default values;
  delete from pin_fails where ts < now() - interval '1 day';
  return false;
end $$;

create or replace function _bad_pin() returns jsonb language sql security definer set search_path = public as $$
  select jsonb_build_object('ok', false, 'error',
    case when (select count(*) from pin_fails where ts > now() - interval '10 minutes') >= 20 then 'locked' else 'bad_pin' end) $$;

create or replace function _restock(p_items jsonb, p_sign int) returns void language plpgsql security definer set search_path = public as $$
begin
  update products p set stock = greatest(p.stock + p_sign * s.q, 0)
    from (select x->>'pid' id, sum((x->>'qty')::int) q from jsonb_array_elements(p_items) x group by 1) s where p.id = s.id and p.zsrc is null and p.src is null;
  update spirits sp set ml = greatest(sp.ml + p_sign * s.m, 0)
    from (select coalesce(x->>'src', p.src) id, sum((x->>'qty')::int * coalesce((x->>'ml')::int, p.ml)) m
          from jsonb_array_elements(p_items) x left join products p on p.id = x->>'pid'
          where coalesce(x->>'src', p.src) is not null group by 1) s where sp.id = s.id;
  update mixers z set stock = greatest(z.stock + p_sign * s.q, 0)
    from (select x->>'zid' id, sum((x->>'qty')::int) q from jsonb_array_elements(p_items) x where x->>'zid' is not null group by 1) s where z.id = s.id;
  update cups c set stock = greatest(c.stock + p_sign * s.q, 0)
    from (select x->>'cup' id, sum((x->>'qty')::int) q from jsonb_array_elements(p_items) x where coalesce(x->>'cup', '') <> '' group by 1) s where c.id = s.id;
end $$;

-- ---------- לקוח ----------
create or replace function place_order(p_items jsonb, p_method text) returns jsonb language plpgsql security definer set search_path = public as $$
declare it jsonb; p products; z mixers; sp spirits; q int; tot numeric := 0; outi jsonb := '[]'; nP jsonb := '{}'; nZ jsonb := '{}'; nS jsonb := '{}'; o orders;
begin
  if not (select is_open from settings where id = 1) then return '{"ok":false,"error":"closed"}'; end if;
  if p_method is null or p_method not in ('cash','bit') then return '{"ok":false,"error":"bad_method"}'; end if;
  if jsonb_typeof(p_items) is distinct from 'array' or jsonb_array_length(p_items) not between 1 and 40 then return '{"ok":false,"error":"bad_items"}'; end if;
  for it in select * from jsonb_array_elements(p_items) loop
    select * into p from products where id = it->>'pid' and not hide;
    if not found then return '{"ok":false,"error":"unknown_product"}'; end if;
    begin q := (it->>'qty')::int; exception when others then q := null; end;
    if q is null or q not between 1 and 30 then return '{"ok":false,"error":"bad_qty"}'; end if;
    z := null;
    if p.mix then
      select * into z from mixers where id = it->>'zid' and not hide;
      if not found then return '{"ok":false,"error":"bad_option"}'; end if;
    elsif coalesce(it->>'zid', '') <> '' then return '{"ok":false,"error":"bad_option"}';
    end if;
    if p.zsrc is not null then  -- שתייה קלה: בלי מחיר = אזל, המלאי הוא של המיקסר
      if p.price <= 0 then return jsonb_build_object('ok', false, 'error', 'sold_out', 'item', p.name, 'left', 0); end if;
      select * into z from mixers where id = p.zsrc and not hide;
      if not found then return jsonb_build_object('ok', false, 'error', 'sold_out', 'item', p.name, 'left', 0); end if;
    end if;
    if p.src is not null then  -- בקבוק משותף: המלאי במ״ל
      select * into sp from spirits where id = p.src;
      if not found or coalesce(p.ml, 0) <= 0 then return jsonb_build_object('ok', false, 'error', 'sold_out', 'item', p.name, 'left', 0); end if;
      nS := nS || jsonb_build_object(p.src, coalesce((nS->>p.src)::int, 0) + q * p.ml);
      if (nS->>p.src)::int > sp.ml then return jsonb_build_object('ok', false, 'error', 'sold_out', 'item', p.name, 'left', (sp.ml - (nS->>p.src)::int + q * p.ml) / p.ml); end if;
    end if;
    nP := nP || jsonb_build_object(p.id, coalesce((nP->>p.id)::int, 0) + q);
    if p.zsrc is null and p.src is null and (nP->>p.id)::int > p.stock then return jsonb_build_object('ok', false, 'error', 'sold_out', 'item', p.name, 'left', p.stock); end if;
    if z.id is not null then
      nZ := nZ || jsonb_build_object(z.id, coalesce((nZ->>z.id)::int, 0) + q);
      if (nZ->>z.id)::int > z.stock then return jsonb_build_object('ok', false, 'error', 'sold_out', 'item', z.name, 'left', z.stock); end if;
    end if;
    tot := tot + q * p.price;
    outi := outi || jsonb_build_array(jsonb_build_object('pid', p.id, 'zid', z.id, 'name', case when p.zsrc is not null then p.name else p.name || coalesce(' ' || z.name, '') end,
      'qty', q, 'price', p.price, 'cup', p.cup, 'src', p.src, 'ml', p.ml));
  end loop;
  insert into orders (items, total, requested_method) values (outi, tot, p_method) returning * into o;
  return jsonb_build_object('ok', true, 'id', o.id, 'number', o.number, 'total', o.total);
end $$;

-- ---------- ניהול ----------
create or replace function bar_check(p_pin text) returns jsonb language plpgsql security definer set search_path = public as $$
begin
  if not _pin_ok(p_pin) then return _bad_pin(); end if;
  return jsonb_build_object('ok', true, 'default_pin', p_pin = '1912');
end $$;

create or replace function bar_set_paid(p_pin text, p_id uuid, p_method text) returns jsonb language plpgsql security definer set search_path = public as $$
declare o orders;
begin
  if not _pin_ok(p_pin) then return _bad_pin(); end if;
  select * into o from orders where id = p_id for update;
  if not found then return '{"ok":false,"error":"not_found"}'; end if;
  if o.cancelled_at is not null then return '{"ok":false,"error":"cancelled"}'; end if;
  if p_method is null then
    if o.paid_method is not null then perform _restock(o.items, 1); update orders set paid_method = null, paid_at = null where id = p_id; end if;
  elsif p_method in ('cash','bit') then
    if o.paid_method is null then perform _restock(o.items, -1); update orders set paid_method = p_method, paid_at = now() where id = p_id;
    else update orders set paid_method = p_method where id = p_id; end if;
  else return '{"ok":false,"error":"bad_method"}'; end if;
  return '{"ok":true}';
end $$;

create or replace function bar_set_served(p_pin text, p_id uuid, p_served boolean) returns jsonb language plpgsql security definer set search_path = public as $$
begin
  if not _pin_ok(p_pin) then return _bad_pin(); end if;
  update orders set served_at = case when p_served then now() end where id = p_id;
  return '{"ok":true}';
end $$;

create or replace function bar_cancel(p_pin text, p_id uuid, p_cancel boolean) returns jsonb language plpgsql security definer set search_path = public as $$
begin
  if not _pin_ok(p_pin) then return _bad_pin(); end if;
  if p_cancel and exists (select 1 from orders where id = p_id and paid_method is not null) then return '{"ok":false,"error":"paid"}'; end if;
  update orders set cancelled_at = case when p_cancel then now() end where id = p_id;
  return '{"ok":true}';
end $$;

create or replace function bar_save_product(p_pin text, p jsonb) returns jsonb language plpgsql security definer set search_path = public as $$
begin
  if not _pin_ok(p_pin) then return _bad_pin(); end if;
  if coalesce(p->>'id', '') = '' or coalesce(p->>'name', '') = '' or (p->>'price')::numeric < 0 or (p->>'stock')::int < 0 then
    return '{"ok":false,"error":"bad_input"}'; end if;
  insert into products (id, name, cat, price, stock, mix, hide, sort, cup)
  values (p->>'id', left(p->>'name', 60), left(coalesce(nullif(p->>'cat', ''), 'אחר'), 40), (p->>'price')::numeric, (p->>'stock')::int,
          coalesce((p->>'mix')::boolean, false), coalesce((p->>'hide')::boolean, false), coalesce((p->>'sort')::int, 0), nullif(p->>'cup', ''))
  on conflict (id) do update set name = excluded.name, cat = excluded.cat, price = excluded.price, stock = excluded.stock,
    mix = excluded.mix, hide = excluded.hide, sort = excluded.sort, cup = excluded.cup;
  return '{"ok":true}';
exception when others then return '{"ok":false,"error":"bad_input"}';
end $$;

create or replace function bar_delete_product(p_pin text, p_id text) returns jsonb language plpgsql security definer set search_path = public as $$
begin
  if not _pin_ok(p_pin) then return _bad_pin(); end if;
  delete from products where id = p_id; return '{"ok":true}';
end $$;

create or replace function bar_save_mixer(p_pin text, z jsonb) returns jsonb language plpgsql security definer set search_path = public as $$
begin
  if not _pin_ok(p_pin) then return _bad_pin(); end if;
  if coalesce(z->>'id', '') = '' or coalesce(z->>'name', '') = '' or (z->>'stock')::int < 0 then return '{"ok":false,"error":"bad_input"}'; end if;
  insert into mixers (id, name, stock, hide, sort)
  values (z->>'id', left(z->>'name', 40), (z->>'stock')::int, coalesce((z->>'hide')::boolean, false), coalesce((z->>'sort')::int, 0))
  on conflict (id) do update set name = excluded.name, stock = excluded.stock, hide = excluded.hide, sort = excluded.sort;
  return '{"ok":true}';
exception when others then return '{"ok":false,"error":"bad_input"}';
end $$;

create or replace function bar_delete_mixer(p_pin text, p_id text) returns jsonb language plpgsql security definer set search_path = public as $$
begin
  if not _pin_ok(p_pin) then return _bad_pin(); end if;
  delete from mixers where id = p_id; return '{"ok":true}';
end $$;

create or replace function bar_save_cup(p_pin text, c jsonb) returns jsonb language plpgsql security definer set search_path = public as $$
begin
  if not _pin_ok(p_pin) then return _bad_pin(); end if;
  if (c->>'stock')::int < 0 then return '{"ok":false,"error":"bad_input"}'; end if;
  update cups set stock = (c->>'stock')::int where id = c->>'id';
  if not found then return '{"ok":false,"error":"bad_input"}'; end if;
  return '{"ok":true}';
exception when others then return '{"ok":false,"error":"bad_input"}';
end $$;

create or replace function bar_save_spirit(p_pin text, s jsonb) returns jsonb language plpgsql security definer set search_path = public as $$
begin
  if not _pin_ok(p_pin) then return _bad_pin(); end if;
  if (s->>'ml')::int < 0 then return '{"ok":false,"error":"bad_input"}'; end if;
  update spirits set ml = (s->>'ml')::int where id = s->>'id';
  if not found then return '{"ok":false,"error":"bad_input"}'; end if;
  return '{"ok":true}';
exception when others then return '{"ok":false,"error":"bad_input"}';
end $$;

create or replace function bar_update_settings(p_pin text, s jsonb) returns jsonb language plpgsql security definer set search_path = public as $$
begin
  if not _pin_ok(p_pin) then return _bad_pin(); end if;
  update settings set
    is_open = coalesce((s->>'is_open')::boolean, is_open),
    bit_phone = left(coalesce(s->>'bit_phone', bit_phone), 20),
    bit_link = case when s ? 'bit_link' and (s->>'bit_link' = '' or s->>'bit_link' like 'https://%') then left(s->>'bit_link', 300) else bit_link end
  where id = 1;
  return '{"ok":true}';
end $$;

create or replace function bar_get_private(p_pin text) returns jsonb language plpgsql security definer set search_path = public as $$
begin
  if not _pin_ok(p_pin) then return _bad_pin(); end if;
  return jsonb_build_object('ok', true, 'data', (select data from secrets where id = 1));
end $$;

create or replace function bar_save_private(p_pin text, v jsonb) returns jsonb language plpgsql security definer set search_path = public as $$
begin
  if not _pin_ok(p_pin) then return _bad_pin(); end if;
  if jsonb_typeof(v) <> 'object' or length(v::text) > 20000 then return '{"ok":false,"error":"bad_input"}'; end if;
  update secrets set data = v where id = 1; return '{"ok":true}';
end $$;

create or replace function bar_change_pin(p_pin text, p_new text) returns jsonb language plpgsql security definer set search_path = public as $$
begin
  if not _pin_ok(p_pin) then return _bad_pin(); end if;
  if p_new !~ '^[0-9]{4,8}$' then return '{"ok":false,"error":"bad_new_pin"}'; end if;
  update secrets set pin = p_new where id = 1; return '{"ok":true}';
end $$;

create or replace function bar_reset_orders(p_pin text) returns jsonb language plpgsql security definer set search_path = public as $$
begin
  if not _pin_ok(p_pin) then return _bad_pin(); end if;
  delete from orders where true;
  perform setval('order_no_seq', 101, false);
  return '{"ok":true}';
end $$;

-- הרשאות: רק הפונקציות הציבוריות פתוחות לגולשים
revoke execute on all functions in schema public from public, anon, authenticated;
grant execute on function place_order(jsonb, text), bar_check(text), bar_set_paid(text, uuid, text), bar_set_served(text, uuid, boolean),
  bar_cancel(text, uuid, boolean), bar_save_product(text, jsonb), bar_delete_product(text, text), bar_save_mixer(text, jsonb),
  bar_delete_mixer(text, text), bar_update_settings(text, jsonb), bar_get_private(text), bar_save_private(text, jsonb),
  bar_change_pin(text, text), bar_reset_orders(text), bar_save_cup(text, jsonb), bar_save_spirit(text, jsonb) to anon, authenticated;
grant usage on schema public to anon, authenticated;
grant select on products, mixers, settings, orders, cups, spirits to anon, authenticated;
revoke insert, update, delete on products, mixers, settings, orders, cups, spirits, secrets, pin_fails from anon, authenticated;
revoke select on secrets, pin_fails from anon, authenticated;

-- זמן אמת
do $$ begin alter publication supabase_realtime add table products; exception when others then null; end $$;
do $$ begin alter publication supabase_realtime add table mixers; exception when others then null; end $$;
do $$ begin alter publication supabase_realtime add table settings; exception when others then null; end $$;
do $$ begin alter publication supabase_realtime add table orders; exception when others then null; end $$;
do $$ begin alter publication supabase_realtime add table cups; exception when others then null; end $$;
do $$ begin alter publication supabase_realtime add table spirits; exception when others then null; end $$;
