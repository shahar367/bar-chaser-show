-- מיגרציה 16.12: כוסות חד"פ ומנצ׳יז. להריץ פעם אחת על פרויקט קיים (בטוח להריץ שוב).

alter table products add column if not exists cup text check (cup in ('shot','cold','hot'));

create table if not exists cups (id text primary key check (id in ('shot','cold','hot')), name text not null,
  stock int not null default 0 check (stock >= 0), sort int not null default 0);

alter table cups enable row level security;

drop policy if exists r on cups;     create policy r on cups     for select using (true);

insert into cups (id, name, stock, sort) values ('shot','צ׳ייסר',0,1), ('cold','קר',0,2), ('hot','חם',0,3) on conflict (id) do nothing;

update products set cup = 'cold' where id in ('gs','mk','sg','mv','mg','ma','mj','mc') and cup is null;

update products set cup = 'shot' where id in ('cv','cg','ca') and cup is null;

insert into products (id, name, cat, price, stock, mix, sort) values
  ('nn','נאצ׳וס','מנצ׳יז',10,0,false,(select coalesce(max(sort),0)+1 from products)), ('np','פיצוחי מנצ׳יז','מנצ׳יז',8,0,false,(select coalesce(max(sort),0)+2 from products))
on conflict (id) do nothing;

create or replace function _restock(p_items jsonb, p_sign int) returns void language plpgsql security definer set search_path = public as $$
begin
  update products p set stock = greatest(p.stock + p_sign * s.q, 0)
    from (select x->>'pid' id, sum((x->>'qty')::int) q from jsonb_array_elements(p_items) x group by 1) s where p.id = s.id;
  update mixers z set stock = greatest(z.stock + p_sign * s.q, 0)
    from (select x->>'zid' id, sum((x->>'qty')::int) q from jsonb_array_elements(p_items) x where x->>'zid' is not null group by 1) s where z.id = s.id;
  update cups c set stock = greatest(c.stock + p_sign * s.q, 0)
    from (select x->>'cup' id, sum((x->>'qty')::int) q from jsonb_array_elements(p_items) x where coalesce(x->>'cup', '') <> '' group by 1) s where c.id = s.id;
end $$;


create or replace function place_order(p_items jsonb, p_method text) returns jsonb language plpgsql security definer set search_path = public as $$
declare it jsonb; p products; z mixers; q int; tot numeric := 0; outi jsonb := '[]'; nP jsonb := '{}'; nZ jsonb := '{}'; o orders;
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
    nP := nP || jsonb_build_object(p.id, coalesce((nP->>p.id)::int, 0) + q);
    if (nP->>p.id)::int > p.stock then return jsonb_build_object('ok', false, 'error', 'sold_out', 'item', p.name, 'left', p.stock); end if;
    if z.id is not null then
      nZ := nZ || jsonb_build_object(z.id, coalesce((nZ->>z.id)::int, 0) + q);
      if (nZ->>z.id)::int > z.stock then return jsonb_build_object('ok', false, 'error', 'sold_out', 'item', z.name, 'left', z.stock); end if;
    end if;
    tot := tot + q * p.price;
    outi := outi || jsonb_build_array(jsonb_build_object('pid', p.id, 'zid', z.id, 'name', p.name || coalesce(' ' || z.name, ''), 'qty', q, 'price', p.price, 'cup', p.cup));
  end loop;
  insert into orders (items, total, requested_method) values (outi, tot, p_method) returning * into o;
  return jsonb_build_object('ok', true, 'id', o.id, 'number', o.number, 'total', o.total);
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


create or replace function bar_save_cup(p_pin text, c jsonb) returns jsonb language plpgsql security definer set search_path = public as $$
begin
  if not _pin_ok(p_pin) then return _bad_pin(); end if;
  if (c->>'stock')::int < 0 then return '{"ok":false,"error":"bad_input"}'; end if;
  update cups set stock = (c->>'stock')::int where id = c->>'id';
  if not found then return '{"ok":false,"error":"bad_input"}'; end if;
  return '{"ok":true}';
exception when others then return '{"ok":false,"error":"bad_input"}';
end $$;


revoke execute on function _restock(jsonb, int) from public, anon, authenticated;

revoke execute on function bar_save_cup(text, jsonb) from public;

grant execute on function bar_save_cup(text, jsonb) to anon, authenticated;

grant select on cups to anon, authenticated;

revoke insert, update, delete on cups from anon, authenticated;

do $$ begin alter publication supabase_realtime add table cups; exception when others then null; end $$;

select (select count(*) from cups) cups, (select count(*) from products where cup is not null) with_cup, (select count(*) from products where cat='מנצ׳יז') munchies;