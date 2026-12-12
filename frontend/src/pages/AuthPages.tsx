import { zodResolver } from '@hookform/resolvers/zod';
import { useMutation } from '@tanstack/react-query';
import type { ReactNode } from 'react';
import { useForm } from 'react-hook-form';
import { Link, Navigate, useLocation } from 'react-router';
import { z } from 'zod';
import { api } from '../api/endpoints';
import { sessionStore } from '../api/session-store';
import { Field } from '../components/Field';
import { Notice } from '../components/states';
import { useSession } from '../features/auth/useSession';

const email = z.email('Enter a valid email address');
const loginSchema = z.object({ email, password: z.string().min(1, 'Enter your password') });
const registerSchema = z.object({
  name: z.string().trim().min(2, 'Enter your name'),
  email,
  password: z.string().min(8, 'Use at least 8 characters').max(72),
});

/** Where to go once a session exists: back to the page that asked for sign-in. */
function useReturnPath() {
  const state = useLocation().state as { from?: string } | null;
  return state?.from?.startsWith('/') ? state.from : '/events';
}

function Layout({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="panel mx-auto max-w-md p-8">
      <h1 className="mb-6 text-3xl font-extrabold">{title}</h1>
      {children}
    </section>
  );
}

export function LoginPage() {
  const session = useSession();
  const returnPath = useReturnPath();
  const form = useForm({
    resolver: zodResolver(loginSchema),
    defaultValues: { email: '', password: '' },
  });
  const login = useMutation({
    mutationFn: api.login,
    onSuccess: (result) => {
      sessionStore.set(result);
      sessionStore.remember();
    },
  });
  const { errors } = form.formState;

  if (session) return <Navigate to={returnPath} replace />;

  return (
    <Layout title="Sign in">
      <form
        noValidate
        className="space-y-4"
        onSubmit={form.handleSubmit((values) => login.mutate(values))}
      >
        <Field label="Email" error={errors.email?.message}>
          <input className="input" type="email" autoComplete="email" {...form.register('email')} />
        </Field>
        <Field label="Password" error={errors.password?.message}>
          <input
            className="input"
            type="password"
            autoComplete="current-password"
            {...form.register('password')}
          />
        </Field>
        {login.isError && <Notice tone="error">{login.error.message}</Notice>}
        <button type="submit" className="btn-primary w-full" disabled={login.isPending}>
          {login.isPending ? 'Signing in…' : 'Sign in'}
        </button>
      </form>
      <p className="text-muted mt-5 text-sm">
        New here?{' '}
        <Link to="/register" className="text-flame font-semibold">
          Create an account
        </Link>
      </p>
    </Layout>
  );
}

export function RegisterPage() {
  const session = useSession();
  const returnPath = useReturnPath();
  const form = useForm({
    resolver: zodResolver(registerSchema),
    defaultValues: { name: '', email: '', password: '' },
  });
  const register = useMutation({
    mutationFn: api.register,
    onSuccess: (result) => {
      if (!result.requiresEmailConfirmation) {
        sessionStore.set(result);
        sessionStore.remember();
      }
    },
  });
  const { errors } = form.formState;

  if (session) return <Navigate to={returnPath} replace />;

  if (register.data?.requiresEmailConfirmation) {
    return (
      <Layout title="Check your email">
        <p className="text-muted mb-5">
          Confirm your address using the link we sent, then sign in.
        </p>
        <Link to="/login" className="btn-primary w-full">
          Go to sign in
        </Link>
      </Layout>
    );
  }

  return (
    <Layout title="Create your account">
      <form
        noValidate
        className="space-y-4"
        onSubmit={form.handleSubmit((values) => register.mutate(values))}
      >
        <Field label="Full name" error={errors.name?.message}>
          <input className="input" autoComplete="name" {...form.register('name')} />
        </Field>
        <Field label="Email" error={errors.email?.message}>
          <input className="input" type="email" autoComplete="email" {...form.register('email')} />
        </Field>
        <Field label="Password" error={errors.password?.message}>
          <input
            className="input"
            type="password"
            autoComplete="new-password"
            {...form.register('password')}
          />
        </Field>
        {register.isError && <Notice tone="error">{register.error.message}</Notice>}
        <button type="submit" className="btn-primary w-full" disabled={register.isPending}>
          {register.isPending ? 'Creating account…' : 'Create account'}
        </button>
      </form>
      <p className="text-muted mt-5 text-sm">
        Already registered?{' '}
        <Link to="/login" className="text-flame font-semibold">
          Sign in
        </Link>
      </p>
    </Layout>
  );
}
