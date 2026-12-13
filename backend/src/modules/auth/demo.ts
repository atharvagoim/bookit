/**
 * Two accounts anyone may try with one click. Addresses ending in .example can never receive
 * mail, so nobody can claim one. Their password is only ever known to the server.
 */
export const DEMO = {
  customer: { email: 'demo.customer@bookit.example', name: 'Demo Customer' },
  admin: { email: 'demo.admin@bookit.example', name: 'Demo Admin' },
};

const emails = new Set(Object.values(DEMO).map(({ email }) => email));

export const isDemo = (email: string) => emails.has(email.toLowerCase());
