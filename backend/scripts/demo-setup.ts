import { randomBytes } from 'node:crypto';
import { appendFileSync, readFileSync } from 'node:fs';
import { DEMO } from '../src/modules/auth/demo.js';
import { connectAsOwner } from './connect.js';

/**
 * Makes the two demo accounts in Supabase, or gives them the current DEMO_PASSWORD again. Done in
 * the database because signing up would send a confirmation email that nobody could ever open.
 */
let password = process.env.DEMO_PASSWORD;
if (!password) {
  password = randomBytes(24).toString('base64url');
  const before = readFileSync('.env', 'utf8');
  appendFileSync('.env', `${before.endsWith('\n') ? '' : '\n'}DEMO_PASSWORD=${password}\n`);
  console.log('Added DEMO_PASSWORD to backend/.env');
}

const { pool } = connectAsOwner();
const client = await pool.connect();
try {
  await client.query('BEGIN');
  for (const [role, { email, name }] of Object.entries(DEMO)) {
    const updated = await client.query(
      `UPDATE auth.users SET encrypted_password = extensions.crypt($2, extensions.gen_salt('bf')),
         updated_at = now() WHERE email = $1`,
      [email, password],
    );
    if (!updated.rowCount) {
      // The empty tokens matter: Supabase Auth cannot read a user where they are null.
      const { rows } = await client.query(
        `INSERT INTO auth.users (instance_id, id, aud, role, email, encrypted_password,
           email_confirmed_at, raw_app_meta_data, raw_user_meta_data, created_at, updated_at,
           confirmation_token, recovery_token, email_change, email_change_token_new)
         VALUES ('00000000-0000-0000-0000-000000000000', gen_random_uuid(), 'authenticated',
           'authenticated', $1, extensions.crypt($2, extensions.gen_salt('bf')), now(),
           '{"provider":"email","providers":["email"]}', $3, now(), now(), '', '', '', '')
         RETURNING id`,
        [email, password, { name }],
      );
      const { id } = rows[0] as { id: string };
      await client.query(
        `INSERT INTO auth.identities (provider_id, user_id, provider, identity_data,
           last_sign_in_at, created_at, updated_at)
         VALUES ($1::text, $1::uuid, 'email', $2, now(), now(), now())`,
        [id, { sub: id, email, email_verified: true, phone_verified: false }],
      );
    }
    const profile = await client.query(
      'UPDATE public.profiles SET role = $2, updated_at = now() WHERE email = $1',
      [email, role],
    );
    if (profile.rowCount !== 1) throw new Error(`No profile was made for the demo ${role}`);
  }
  await client.query('COMMIT');
  console.log('The demo customer and demo admin are ready');
} catch (error) {
  await client.query('ROLLBACK');
  throw error;
} finally {
  client.release();
  await pool.end();
}
