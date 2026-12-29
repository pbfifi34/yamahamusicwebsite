-- Bootstrap the first administrator once.
-- Run this in the Supabase SQL editor after you have created the first account
-- through the public sign-up flow. Replace the email address with the first
-- administrator's email.

UPDATE public.profiles
   SET role = 'admin',
       approved = true,
       updated_at = now()
 WHERE id = (
   SELECT id FROM auth.users WHERE email = 'REPLACE_WITH_FIRST_ADMIN_EMAIL@example.com'
 );
