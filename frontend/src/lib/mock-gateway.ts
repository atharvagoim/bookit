/**
 * The browser side of the mock payment gateway. Like a real provider's, it turns payment details
 * into a token, so the details are never sent to Bookit. It only knows the test values below,
 * which keeps anyone from typing a real card into a demonstration.
 */
export const TEST_CARDS = { approved: '4111 1111 1111 1111', declined: '4000 0000 0000 0002' };
export const TEST_UPI = { approved: 'success@mock', declined: 'failure@mock' };

export type Method =
  { kind: 'card'; number: string; expiry: string; cvv: string } | { kind: 'upi'; id: string };

const digits = (value: string) => value.replace(/\s/g, '');

/** True when MM/YY is a real month that has not passed. */
function inDate(expiry: string, now: Date) {
  const [, month = '', year = ''] = /^(0[1-9]|1[0-2])\/(\d{2})$/.exec(expiry.trim()) ?? [];
  // The card is good to the end of its month.
  return Boolean(month) && new Date(2000 + Number(year), Number(month), 1) > now;
}

const token = (approved: boolean) => `mock_${approved ? 'ok' : 'declined'}_${crypto.randomUUID()}`;

export function tokenise(method: Method, now = new Date()): { token: string } | { error: string } {
  if (method.kind === 'upi') {
    const id = method.id.trim().toLowerCase();
    if (id === TEST_UPI.approved) return { token: token(true) };
    if (id === TEST_UPI.declined) return { token: token(false) };
    return { error: 'Use one of the test UPI IDs shown above' };
  }
  const number = digits(method.number);
  const approved = number === digits(TEST_CARDS.approved);
  if (!approved && number !== digits(TEST_CARDS.declined)) {
    return { error: 'Use one of the test cards shown above; real cards are not accepted' };
  }
  if (!inDate(method.expiry, now)) return { error: 'Enter an expiry date in the future as MM/YY' };
  if (!/^\d{3}$/.test(method.cvv)) return { error: 'The CVV is 3 digits' };
  return { token: token(approved) };
}
