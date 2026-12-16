-- מיגרציה 17.12: שתייה קלה מקושרת למיקסרים. בטוח להריץ שוב.

alter table products add column if not exists zsrc text;

insert into products (id, name, cat, price, stock, mix, sort, cup, zsrc)
  select 's_' || z.id, z.name, 'שתייה קלה', 0, 0, false, 20 + z.sort, 'cold', z.id from mixers z
on conflict (id) do nothing;

create or replace function _restock(p_items jsonb, p_sign int) returns void language plpgsql security definer set search_path = public as $$
begin
  update products p set stock = greatest(p.stock + p_sign * s.q, 0)
    from (select x->>'pid' id, sum((x->>'qty')::int) q from jsonb_array_elements(p_items) x group by 1) s where p.id = s.id and p.zsrc is null;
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
    if p.zsrc is not null then  -- שתייה קלה: בלי מחיר = אזל, המלאי הוא של המיקסר
      if p.price <= 0 then return jsonb_build_object('ok', false, 'error', 'sold_out', 'item', p.name, 'left', 0); end if;
      select * into z from mixers where id = p.zsrc and not hide;
      if not found then return jsonb_build_object('ok', false, 'error', 'sold_out', 'item', p.name, 'left', 0); end if;
    end if;
    nP := nP || jsonb_build_object(p.id, coalesce((nP->>p.id)::int, 0) + q);
    if p.zsrc is null and (nP->>p.id)::int > p.stock then return jsonb_build_object('ok', false, 'error', 'sold_out', 'item', p.name, 'left', p.stock); end if;
    if z.id is not null then
      nZ := nZ || jsonb_build_object(z.id, coalesce((nZ->>z.id)::int, 0) + q);
      if (nZ->>z.id)::int > z.stock then return jsonb_build_object('ok', false, 'error', 'sold_out', 'item', z.name, 'left', z.stock); end if;
    end if;
    tot := tot + q * p.price;
    outi := outi || jsonb_build_array(jsonb_build_object('pid', p.id, 'zid', z.id, 'name', case when p.zsrc is not null then p.name else p.name || coalesce(' ' || z.name, '') end, 'qty', q, 'price', p.price, 'cup', p.cup));
  end loop;
  insert into orders (items, total, requested_method) values (outi, tot, p_method) returning * into o;
  return jsonb_build_object('ok', true, 'id', o.id, 'number', o.number, 'total', o.total);
end $$;


select string_agg(id || ':' || name || ':' || zsrc, '  ' order by sort) from products where zsrc is not null;