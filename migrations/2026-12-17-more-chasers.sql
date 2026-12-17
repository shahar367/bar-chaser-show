-- צ׳ייסר לכל משקה חריף במיקס שעוד אין לו: ג׳ים בים וקמפרי (מחיר 12, מלאי ועלות 0 עד שממלאים בניהול). בטוח להריץ שוב.
insert into products (id, name, cat, price, stock, mix, sort, cup) values
  ('cj','צ׳ייסר ג׳ים בים','צ׳ייסרים',12,0,false,11,'shot'), ('cc','צ׳ייסר קמפרי','צ׳ייסרים',12,0,false,11,'shot')
on conflict (id) do nothing;
select string_agg(id || '=' || name || '/' || price || '/' || stock || '/' || hide, ' ' order by sort, id) from products where cat = 'צ׳ייסרים';
