-- AYUOB OS — optional seed data. Run AFTER creating the owner account.
-- No fake deadlines, progress, revenue or task history are inserted.

-- Initial editable owner profile (only applied to the freshly created owner).
update public.profiles
set full_name = 'Ayuob Adan Abdi',
    professional_identity = 'Full-Stack Developer, AI Researcher, Technology Entrepreneur',
    company = 'JSOM TECH',
    academic_institution = 'Zamzam University of Science and Technology',
    interests = array['Artificial Intelligence','Machine Learning','Natural Language Processing','Deep Learning','Software Engineering','Research','Entrepreneurship'],
    programming_languages = array['Python','JavaScript','SQL'],
    long_term_vision = 'Become an AI researcher and technology entrepreneur',
    daily_available_minutes = 120
where is_owner = true and full_name = 'AYUOB OS Owner';

-- The eight initial projects, all at 0% with no invented dates or history.
with owner as (
  select user_id from public.profiles where is_owner = true limit 1
)
insert into public.projects
  (user_id, name, slug, description, category, status, priority, progress, progress_mode, technologies)
select o.user_id, v.name, v.slug, v.description, v.category, 'Idea', 'Medium', 0, 'auto_tasks', '{}'::text[]
from (values
  ('E-MADAARIS', 'e-madaaris', 'School Management SaaS.', 'Education'),
  ('JSOM TECH Website', 'jsom-tech-website', 'Company website and digital presence.', 'Business'),
  ('Baidoa Bedrock Academy', 'baidoa-bedrock-academy', 'Education and ICT platform.', 'Education'),
  ('ZUST Contributions PWA', 'zust-contributions-pwa', 'University contribution management.', 'Education'),
  ('Somali TTS / CaawiyeAI', 'somali-tts-caawiyeai', 'Somali language text-to-speech.', 'Artificial Intelligence'),
  ('Climate Risk Prediction', 'climate-risk-prediction', 'AI-driven climate research.', 'Research'),
  ('Somali Datasets', 'somali-datasets', 'Language data and AI resources.', 'Artificial Intelligence'),
  ('Research Publications', 'research-publications', 'Academic research and publications.', 'Research')
) as v(name, slug, description, category)
cross join owner o
where exists (select 1 from owner)
on conflict (user_id, slug) do nothing;
