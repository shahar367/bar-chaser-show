-- טקילה: בקבוק משותף למיקס (60 מ״ל) ולצ׳ייסר (30 מ״ל). מלאי 0 עד שממלאים קנייה. בטוח להריץ שוב.
insert into spirits (id, name, ml, sort) values ('tequila','טקילה',0,6) on conflict (id) do nothing;
insert into products (id, name, cat, price, stock, mix, sort, cup, src, ml) values
  ('mt','טקילה','מיקסים',30,0,true,8,'cold','tequila',60), ('ct','צ׳ייסר טקילה','צ׳ייסרים',12,0,false,11,'shot','tequila',30)
on conflict (id) do nothing;
select id, name, price, src, ml from products where src = 'tequila';
