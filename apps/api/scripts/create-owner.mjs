/**
 * Secure administrative owner setup. Run locally with service-role credentials:
 *   node apps/api/scripts/create-owner.mjs owner@example.com 'strong-password'
 * Never commit real credentials or passwords to the repository.
 */
import { config } from 'dotenv';
import { createClient } from '@supabase/supabase-js';
import { resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
config({ path: resolve(here, '../../../.env') });
config({ path: resolve(here, '../../.env') });

const url = process.env.SUPABASE_URL;
const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
const email = process.argv[2] || process.env.OWNER_EMAIL;
const password = process.argv[3] || process.env.OWNER_PASSWORD;

if (!url || !serviceKey) {
  console.error('Set SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY in your .env first.');
  process.exit(1);
}
if (!email || !password || password.length < 8) {
  console.error('Usage: create-owner.mjs <owner-email> <password-min-8-chars>');
  process.exit(1);
}

const admin = createClient(url, serviceKey, { auth: { persistSession: false, autoRefreshToken: false } });

let userId;
const created = await admin.auth.admin.createUser({
  email,
  password,
  email_confirm: true,
  user_metadata: { full_name: 'Ayuob Adan Abdi' },
});

if (created.error) {
  if (/already.*registered|already exists/i.test(created.error.message)) {
    for (let page = 1; page <= 20; page += 1) {
      const { data, error } = await admin.auth.admin.listUsers({ page, perPage: 500 });
      if (error) { console.error(error.message); process.exit(1); }
      const found = data.users.find((u) => u.email?.toLowerCase() === email.toLowerCase());
      if (found) { userId = found.id; break; }
      if (!data.users.length) break;
    }
    if (!userId) { console.error('Account exists but could not be found.'); process.exit(1); }
    console.log('Existing account found. Granting owner access…');
  } else {
    console.error(created.error.message);
    process.exit(1);
  }
} else {
  userId = created.data.user.id;
  console.log('Owner account created.');
}

const { error: profileError } = await admin
  .from('profiles')
  .upsert({
    user_id: userId,
    email,
    is_owner: true,
    full_name: 'Ayuob Adan Abdi',
    professional_identity: 'Full-Stack Developer, AI Researcher, Technology Entrepreneur',
    company: 'JSOM TECH',
    academic_institution: 'Zamzam University of Science and Technology',
    interests: ['Artificial Intelligence', 'Machine Learning', 'Natural Language Processing', 'Deep Learning', 'Software Engineering', 'Research', 'Entrepreneurship'],
    programming_languages: ['Python', 'JavaScript', 'SQL'],
    long_term_vision: 'Become an AI researcher and technology entrepreneur',
    daily_available_minutes: 120,
  }, { onConflict: 'user_id' });

if (profileError) { console.error(profileError.message); process.exit(1); }

const { error: settingsError } = await admin
  .from('user_settings')
  .upsert({ user_id: userId }, { onConflict: 'user_id' });
if (settingsError) { console.error(settingsError.message); process.exit(1); }
console.log(`Owner access granted to ${email}. Disable public sign-ups in Supabase Auth settings.`);
