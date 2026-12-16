-- מיגרציה 16.12 (2): קערות חד״פ למנצ׳יז. בטוח להריץ שוב.
alter table cups drop constraint if exists cups_id_check;
alter table cups add constraint cups_id_check check (id in ('shot','cold','hot','bowl_s','bowl_l'));
alter table products drop constraint if exists products_cup_check;
alter table products add constraint products_cup_check check (cup in ('shot','cold','hot','bowl_s','bowl_l'));
insert into cups (id, name, stock, sort) values ('bowl_s','קערה קטנה',0,4), ('bowl_l','קערה גדולה',0,5) on conflict (id) do nothing;
update products set cup = 'bowl_l' where id = 'nn' and cup is null;
update products set cup = 'bowl_s' where id = 'np' and cup is null;
select string_agg(id || '=' || stock, ' ' order by sort) cups, (select string_agg(id || ':' || coalesce(cup,'-'), ' ') from products where id in ('nn','np')) munchies from cups;