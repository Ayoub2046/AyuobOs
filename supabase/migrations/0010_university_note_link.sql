-- AYUOB OS — Link University Hub Video Study Notes directly to main Notes table
alter table if exists public.university_items
  add column if not exists linked_note_id uuid references public.notes(id) on delete set null;
