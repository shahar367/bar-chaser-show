-- בקבוקים משותפים: מיקס (60 מ״ל) וצ׳ייסר (30 מ״ל) של אותו אלכוהול יורדים מאותו מאגר במ״ל.
-- המאגר מאותחל מהמלאי הנוכחי (מנות × מ״ל), כך שללקוחות לא משתנה כלום. בטוח להריץ שוב.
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

create or replace function bar_save_spirit(p_pin text, s jsonb) returns jsonb language plpgsql security definer set search_path = public as $$
begin
  if not _pin_ok(p_pin) then return _bad_pin(); end if;
  if (s->>'ml')::int < 0 then return '{"ok":false,"error":"bad_input"}'; end if;
  update spirits set ml = (s->>'ml')::int where id = s->>'id';
  if not found then return '{"ok":false,"error":"bad_input"}'; end if;
  return '{"ok":true}';
exception when others then return '{"ok":false,"error":"bad_input"}';
end $$;

revoke execute on function bar_save_spirit(text, jsonb), _restock(jsonb, int) from public, anon, authenticated;
grant execute on function bar_save_spirit(text, jsonb), place_order(jsonb, text) to anon, authenticated;
grant select on spirits to anon, authenticated;
revoke insert, update, delete on spirits from anon, authenticated;
do $$ begin alter publication supabase_realtime add table spirits; exception when others then null; end $$;

select 'spirits' t, string_agg(id || '=' || ml, ' ' order by sort) v from spirits
union all select 'linked', string_agg(id || ':' || src || '/' || ml, ' ' order by sort, id) from products where src is not null;
