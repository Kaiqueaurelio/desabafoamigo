-- Move somente os cinco áudios de autoajuda publicados antes da criação
-- da categoria própria. A condição de categoria torna a migration idempotente.
UPDATE public.library_audios
SET category = 'autoajuda'
WHERE title IN (
    'Você é suficiente com Ella Ribeiro',
    'Voltando para o presente com Ella Ribeiro',
    'Um colo para a saudade com Ella Ribeiro',
    'Organizando a mente com Ella Ribeiro',
    'Desligando o dia com Ella Ribeiro'
  )
  AND category <> 'autoajuda';
