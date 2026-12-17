-- מיקסר לימונדה חדש, חמוציות (קיים כבר) מתעדכן במלאי ובעלות, ושתי שורות שתייה קלה.
-- בטוח להריץ שוב. לא נוגע במחירים, בהזמנות או בשורות שתייה קלה שנמחקו (טוניק, תפוזים).
insert into mixers (id, name, stock, sort) values ('z6', 'לימונדה', 30, 6) on conflict (id) do nothing;
update mixers set stock = 30 where id = 'z5';
insert into products (id, name, cat, price, stock, mix, sort, cup, zsrc)
  select 's_' || z.id, z.name, 'שתייה קלה', 8, 0, false, 20 + z.sort, 'cold', z.id from mixers z where z.id in ('z5', 'z6')
on conflict (id) do nothing;
update secrets set data = jsonb_set(data, '{mixCosts}', coalesce(data->'mixCosts', '{}') || '{"z5":1.8,"z6":1.2}'::jsonb) where id = 1;
select 'm' t, string_agg(id || '=' || name || '/' || stock, ' ' order by sort) v from mixers
union all select 'p', string_agg(id || '=' || name || '/' || price, ' ' order by sort) from products where zsrc is not null
union all select 's', (data->'mixCosts')::text from secrets where id = 1;
