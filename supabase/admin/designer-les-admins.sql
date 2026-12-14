-- À exécuter dans Supabase > SQL Editor, après la migration de la banque Consignes.
-- Remplacez les adresses par celles des comptes Picto Lecture à nommer admin.
-- Chaque personne doit déjà avoir créé son compte dans l'app.
insert into public.picto_admins (user_id)
select id from auth.users
where lower(email) in ('premiere.adresse@exemple.be', 'seconde.adresse@exemple.be')
on conflict (user_id) do nothing;

-- Vérification : les comptes admins actuels.
select u.email, a.added_at from public.picto_admins a join auth.users u on u.id = a.user_id;

-- Pour retirer un admin :
-- delete from public.picto_admins where user_id = (select id from auth.users where lower(email) = 'adresse@exemple.be');
