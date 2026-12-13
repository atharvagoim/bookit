import { zodResolver } from '@hookform/resolvers/zod';
import { useMutation } from '@tanstack/react-query';
import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { Link } from 'react-router';
import { ApiError } from '../../api/client';
import { api, type EventDraft } from '../../api/endpoints';
import { Field } from '../../components/Field';
import { Notice } from '../../components/states';
import { categoryLabel, toLocalInput } from '../../lib/format';
import { CATEGORIES, type EventDetails } from '../../lib/types';
import { createFormSchema, eventFormSchema, type EventFormValues } from './event-form.schema';

export function EventForm({
  event,
  onSubmit,
  error,
  saving,
}: {
  /** Present when editing. Seats are then managed from the dashboard. */
  event?: EventDetails;
  onSubmit: (values: EventFormValues) => void;
  error: Error | null;
  saving: boolean;
}) {
  const form = useForm<EventFormValues>({
    resolver: zodResolver(event ? eventFormSchema : createFormSchema),
    defaultValues: {
      eventCode: event?.eventCode ?? '',
      name: event?.name ?? '',
      venue: event?.venue ?? '',
      // A saved category the site no longer offers fails validation, so the admin picks another.
      category: (event?.category ?? 'concert') as EventFormValues['category'],
      description: event?.description ?? '',
      eventDate: event ? toLocalInput(event.eventDate) : '',
      ticketPrice: event?.ticketPrice ?? '',
      totalSeats: event ? String(event.totalSeats) : '',
    },
  });
  const { errors } = form.formState;
  const [draft, setDraft] = useState<EventDraft | null>(null);
  const [draftProblem, setDraftProblem] = useState<string | null>(null);
  const drafting = useMutation({
    mutationFn: api.draftEventContent,
    onSuccess: (result) => {
      setDraft(result);
      form.setValue('description', result.description, { shouldDirty: true });
    },
  });

  function draftWithAi() {
    const { name, venue, category, eventDate, description } = form.getValues();
    const date = new Date(eventDate);
    if (!name.trim() || !venue.trim() || Number.isNaN(date.getTime())) {
      setDraftProblem(
        'Fill in the name, venue and date first so the AI has something to work from.',
      );
      return;
    }
    setDraftProblem(null);
    drafting.mutate({
      name: name.trim(),
      venue: venue.trim(),
      category,
      eventDate: date.toISOString(),
      ...(description.trim() ? { notes: description.trim().slice(0, 500) } : {}),
    });
  }
  const serverErrors = error instanceof ApiError ? error.fieldErrors : [];

  return (
    <form noValidate className="panel grid gap-4 p-6" onSubmit={form.handleSubmit(onSubmit)}>
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Event name" error={errors.name?.message}>
          <input
            className="input"
            placeholder="e.g. Sunset Jazz Night"
            {...form.register('name')}
          />
        </Field>
        <Field label="Event code" error={errors.eventCode?.message}>
          <input
            className="input uppercase placeholder:normal-case"
            placeholder="e.g. JAZZ-001"
            {...form.register('eventCode')}
          />
        </Field>
        <Field label="Venue" error={errors.venue?.message}>
          <input className="input" placeholder="e.g. Blue Room, Pune" {...form.register('venue')} />
        </Field>
        <Field label="Category" error={errors.category?.message}>
          <select className="input" {...form.register('category')}>
            {CATEGORIES.map((category) => (
              <option key={category} value={category}>
                {categoryLabel(category)}
              </option>
            ))}
          </select>
        </Field>
        <Field label="Date and time" error={errors.eventDate?.message}>
          <input className="input" type="datetime-local" {...form.register('eventDate')} />
        </Field>
        <Field label="Ticket price (₹)" error={errors.ticketPrice?.message}>
          <input
            className="input"
            inputMode="decimal"
            placeholder="e.g. 499, or 0 if free"
            {...form.register('ticketPrice')}
          />
        </Field>
        {!event && (
          <Field label="Total seats" error={errors.totalSeats?.message}>
            <input
              className="input"
              inputMode="numeric"
              placeholder="e.g. 120"
              {...form.register('totalSeats')}
            />
          </Field>
        )}
      </div>
      <Field label="Description" error={errors.description?.message}>
        <textarea
          className="input py-2.5"
          rows={4}
          placeholder="What happens, who is on, and what to expect"
          {...form.register('description')}
        />
      </Field>
      <div className="flex flex-wrap items-center gap-3">
        <button
          type="button"
          className="btn-secondary"
          disabled={drafting.isPending}
          onClick={draftWithAi}
        >
          {drafting.isPending ? 'Drafting…' : 'Draft with AI'}
        </button>
        <span className="text-muted text-sm">
          Writes a description you can edit. Nothing is saved.
        </span>
      </div>
      {(draftProblem || drafting.isError) && (
        <Notice tone="error">{draftProblem ?? drafting.error?.message}</Notice>
      )}
      {draft && <DraftSuggestions draft={draft} />}
      {error && (
        <Notice tone="error">
          {serverErrors.length
            ? serverErrors.map((e) => `${e.field}: ${e.message}`).join('. ')
            : error.message}
        </Notice>
      )}
      <div className="flex justify-end gap-3">
        <Link to="/admin/events" className="btn-secondary">
          Back
        </Link>
        <button type="submit" className="btn-primary" disabled={saving}>
          {saving ? 'Saving…' : event ? 'Save changes' : 'Create event'}
        </button>
      </div>
    </form>
  );
}

/** Extra copy from the AI draft. The admin copies what they want; nothing here is saved. */
function DraftSuggestions({ draft }: { draft: EventDraft }) {
  return (
    <section aria-label="AI suggestions" className="border-line space-y-4 rounded-xl border p-4">
      <div>
        <h3 className="text-sm font-bold">Highlights</h3>
        <ul className="list-disc pl-5 text-sm">
          {draft.highlights.map((item) => (
            <li key={item}>{item}</li>
          ))}
        </ul>
      </div>
      <div>
        <h3 className="text-sm font-bold">FAQs</h3>
        <dl className="space-y-2 text-sm">
          {draft.faqs.map((faq) => (
            <div key={faq.question}>
              <dt className="font-semibold">{faq.question}</dt>
              <dd className="text-muted">{faq.answer}</dd>
            </div>
          ))}
        </dl>
      </div>
      <div>
        <h3 className="text-sm font-bold">Promo line</h3>
        <p className="text-sm">{draft.promo}</p>
      </div>
    </section>
  );
}
