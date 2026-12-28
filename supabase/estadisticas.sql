-- Cuántas listas y regalos se han creado. Pegar en Supabase > SQL Editor y pulsar Run.
-- Solo lee totales: no muestra el contenido de ninguna lista.
select coalesce(to_char(creada at time zone 'Europe/Madrid', 'YYYY-MM-DD'), 'TOTAL') as dia,
  count(*) as listas,
  count(*) filter (where tipo = 'deseos') as de_deseos,
  count(*) filter (where tipo = 'reyes') as de_reyes,
  sum((select count(*) from privado.regalos r where r.lista_id = l.id)) as regalos
from privado.listas l
group by rollup (to_char(creada at time zone 'Europe/Madrid', 'YYYY-MM-DD'))
order by dia desc;
