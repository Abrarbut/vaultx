-- Profile photo and optional personal details (src/pages/Profile.jsx). Run after phase12. Safe to re-run.
-- The existing rules on profiles already limit every row to its owner. All new fields may stay empty.
alter table public.profiles
  add column if not exists avatar text
    check (avatar like 'data:image/jpeg;base64,%' and char_length(avatar) <= 100000),
  add column if not exists phone text check (char_length(phone) <= 30),
  add column if not exists birthday date,
  add column if not exists city text check (char_length(city) <= 100),
  add column if not exists job text check (char_length(job) <= 100),
  add column if not exists bio text check (char_length(bio) <= 500);
grant select (avatar, phone, birthday, city, job, bio), update (avatar, phone, birthday, city, job, bio)
  on public.profiles to authenticated;

notify pgrst, 'reload schema';
