import { describe, expect, it } from 'vitest';
import { MAX_TICKETS_PER_BOOKING } from '../../src/modules/bookings/bookings.validators.js';
import { loadPolicies, retrieve } from '../../src/modules/policies/knowledge.js';

const best = (question: string) => retrieve(question)[0];

describe('the policy documents', () => {
  it('has six documents, each with a title, a summary and sections', () => {
    const policies = loadPolicies();
    expect(policies.map((p) => p.slug).sort()).toEqual([
      'ai-assistant',
      'booking',
      'cancellation-and-refunds',
      'event-day',
      'privacy',
      'terms-of-use',
    ]);
    for (const policy of policies) {
      expect(policy.title, policy.slug).not.toBe('');
      expect(policy.summary, policy.slug).not.toBe('');
      expect(policy.sections.length, policy.slug).toBeGreaterThanOrEqual(3);
    }
  });

  it('states the same ticket limit the code enforces', () => {
    const booking = loadPolicies().find((p) => p.slug === 'booking')!;
    expect(booking.markdown).toContain(`1 to ${MAX_TICKETS_PER_BOOKING} tickets`);
  });
});

describe('finding the passages that answer a question', () => {
  it.each([
    ['Can I cancel my booking?', 'cancellation-and-refunds'],
    ['Will I get my money back?', 'cancellation-and-refunds'],
    ['How many tickets can I buy at once?', 'booking'],
    ['What data do you store about me?', 'privacy'],
    ['Is there wheelchair access?', 'event-day'],
    ['Can kids come along?', 'event-day'],
  ])('puts the right document first for “%s”', (question, slug) => {
    expect(best(question)?.slug).toBe(slug);
  });

  it('returns at most four passages, each with an id, title and text', () => {
    const found = retrieve('booking event tickets cancel price venue account');
    expect(found.length).toBeGreaterThan(0);
    expect(found.length).toBeLessThanOrEqual(4);
    for (const passage of found) {
      expect(passage.id).toMatch(/^[a-z-]+#\d+$/);
      expect(passage.section).not.toBe('');
      expect(passage.text).not.toBe('');
    }
  });

  it('finds nothing for words the documents never mention', () => {
    expect(retrieve('zxqv blorptangle')).toEqual([]);
    expect(retrieve('the of and is')).toEqual([]);
  });
});
