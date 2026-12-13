import { Icon } from '../components/Icon';
import { zodResolver } from '@hookform/resolvers/zod';
import { useMutation } from '@tanstack/react-query';
import { useId, useState, type ReactNode } from 'react';
import { useForm } from 'react-hook-form';
import { z } from 'zod';
import { api } from '../api/endpoints';
import { sessionStore } from '../api/session-store';
import { Field } from '../components/Field';
import { Notice } from '../components/states';
import { ProfilePhoto } from '../features/auth/ProfilePhoto';
import { useSession } from '../features/auth/useSession';
import { useSignOut } from '../features/auth/useSignOut';
import type { Session, User } from '../lib/types';

const password = z.string().min(8, 'Use at least 8 characters').max(72);
const current = z.string().min(1, 'Enter your current password');
const nameSchema = z.object({ name: z.string().trim().min(2, 'Enter your name').max(100) });
const emailSchema = z.object({ email: z.email('Enter a valid email address'), password: current });
const passwordSchema = z.object({ currentPassword: current, newPassword: password });

const keepUser = (user: User) => {
  const now = sessionStore.get();
  if (now) sessionStore.set({ ...now, user });
};
const keepSession = ({ accessToken, expiresAt, user }: Session) =>
  sessionStore.set({ accessToken, expiresAt, user });

/** Closed to begin with, so the page is a short list of titles. */
function Section({ title, children }: { title: string; children: ReactNode }) {
  const id = useId();
  const [open, setOpen] = useState(false);
  return (
    <section aria-labelledby={id} className="panel overflow-hidden">
      <h2 className="font-sans tracking-normal normal-case [font-stretch:100%]">
        <button
          type="button"
          aria-expanded={open}
          aria-controls={`${id}-body`}
          onClick={() => setOpen(!open)}
          className="hover:bg-ink/5 flex min-h-14 w-full cursor-pointer items-center justify-between gap-3 px-5 text-left text-base font-semibold"
        >
          <span id={id}>{title}</span>
          <svg
            viewBox="0 0 12 8"
            aria-hidden="true"
            className={`w-3 shrink-0 transition-transform ${open ? 'rotate-180' : ''}`}
          >
            <path d="m1 1.5 5 5 5-5" fill="none" stroke="currentColor" strokeWidth="1.8" />
          </svg>
        </button>
      </h2>
      {/* Kept in the page while closed, so what was typed is still there. */}
      <div id={`${id}-body`} hidden={!open} className="border-line border-t p-5">
        {children}
      </div>
    </section>
  );
}

function Profile({ user }: { user: User }) {
  const form = useForm({
    resolver: zodResolver(nameSchema),
    defaultValues: { name: user.name },
  });
  const save = useMutation({
    mutationFn: api.rename,
    onSuccess: (result) => keepUser(result.user),
  });
  return (
    <Section title="Profile">
      <ProfilePhoto user={user} />
      <form
        noValidate
        className="space-y-4"
        onSubmit={form.handleSubmit((values) => save.mutate(values))}
      >
        <Field label="Name" error={form.formState.errors.name?.message}>
          <input
            className="input"
            autoComplete="name"
            placeholder="e.g. Priya Shah"
            {...form.register('name')}
          />
        </Field>
        {save.isSuccess && <Notice tone="success">Name saved.</Notice>}
        {save.isError && <Notice tone="error">{save.error.message}</Notice>}
        <button type="submit" className="btn-primary" disabled={save.isPending}>
          {save.isPending ? 'Saving…' : 'Save name'}
        </button>
      </form>
    </Section>
  );
}

function Email({ user }: { user: User }) {
  const form = useForm({
    resolver: zodResolver(emailSchema),
    defaultValues: { email: '', password: '' },
  });
  const change = useMutation({
    mutationFn: api.changeEmail,
    onSuccess: (result) => {
      keepSession(result);
      form.reset();
    },
  });
  const { errors } = form.formState;
  return (
    <Section title="Email">
      <p className="text-muted mb-4 text-sm break-all">You sign in with {user.email}.</p>
      <form
        noValidate
        className="space-y-4"
        onSubmit={form.handleSubmit((values) => change.mutate(values))}
      >
        <Field label="New email" error={errors.email?.message}>
          <input
            className="input"
            type="email"
            autoComplete="email"
            placeholder="you@example.com"
            {...form.register('email')}
          />
        </Field>
        <Field label="Your password" error={errors.password?.message}>
          <input
            className="input"
            type="password"
            autoComplete="current-password"
            placeholder="Your password now"
            {...form.register('password')}
          />
        </Field>
        {change.isSuccess && (
          <Notice tone="success">
            {change.data.pending
              ? `Check your inbox at ${change.variables.email} to confirm. Until then, keep signing in with your current email.`
              : 'Email changed.'}
          </Notice>
        )}
        {change.isError && <Notice tone="error">{change.error.message}</Notice>}
        <button type="submit" className="btn-primary" disabled={change.isPending}>
          {change.isPending ? 'Changing…' : 'Change email'}
        </button>
      </form>
    </Section>
  );
}

function Password() {
  const form = useForm({
    resolver: zodResolver(passwordSchema),
    defaultValues: { currentPassword: '', newPassword: '' },
  });
  const change = useMutation({
    mutationFn: api.changePassword,
    onSuccess: (result) => {
      keepSession(result);
      form.reset();
    },
  });
  const { errors } = form.formState;
  return (
    <Section title="Password">
      <form
        noValidate
        className="space-y-4"
        onSubmit={form.handleSubmit((values) => change.mutate(values))}
      >
        <Field label="Current password" error={errors.currentPassword?.message}>
          <input
            className="input"
            type="password"
            autoComplete="current-password"
            placeholder="Your password now"
            {...form.register('currentPassword')}
          />
        </Field>
        <Field label="New password" error={errors.newPassword?.message}>
          <input
            className="input"
            type="password"
            autoComplete="new-password"
            placeholder="At least 8 characters"
            {...form.register('newPassword')}
          />
        </Field>
        {change.isSuccess && (
          <Notice tone="success">Password changed. Other devices have been signed out.</Notice>
        )}
        {change.isError && <Notice tone="error">{change.error.message}</Notice>}
        <button type="submit" className="btn-primary" disabled={change.isPending}>
          {change.isPending ? 'Changing…' : 'Change password'}
        </button>
      </form>
    </Section>
  );
}

function Leave() {
  const signOut = useSignOut();
  return (
    <button type="button" className="btn-danger w-full" onClick={() => void signOut()}>
      <Icon name="logout" />
      Sign out
    </button>
  );
}

function Devices() {
  // Signing out empties the session, and the page guard takes it from there.
  const leave = useMutation({
    mutationFn: api.signOutEverywhere,
    onSuccess: () => sessionStore.set(null),
  });
  return (
    <Section title="Devices">
      <p className="text-muted mb-4 text-sm">
        Sign out here and on every other phone or computer. Another device can stay signed in for up
        to an hour.
      </p>
      {leave.isError && <Notice tone="error">{leave.error.message}</Notice>}
      <button
        type="button"
        className="btn-danger"
        disabled={leave.isPending}
        onClick={() => leave.mutate()}
      >
        <Icon name="logout" className="mr-1.5" />
        Sign out of all devices
      </button>
    </Section>
  );
}

export function AccountPage() {
  const user = useSession()?.user;
  if (!user) return null;
  return (
    <div className="mx-auto max-w-xl space-y-4">
      <h1 className="text-3xl font-extrabold">Account settings</h1>
      {user.demo ? (
        <p className="bg-brand/10 rounded-xl px-4 py-3 text-sm">
          This is a shared demo account, so its name, email and password cannot be changed. Create
          your own account to try that.
        </p>
      ) : (
        <>
          <Profile user={user} />
          <Email user={user} />
          <Password />
          <Devices />
        </>
      )}
      <Leave />
    </div>
  );
}
