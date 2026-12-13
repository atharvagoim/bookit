import { zodResolver } from '@hookform/resolvers/zod';
import { useMutation } from '@tanstack/react-query';
import type { ReactNode } from 'react';
import { useForm } from 'react-hook-form';
import { Link, Navigate, useLocation } from 'react-router';
import { z } from 'zod';
import { api } from '../api/endpoints';
import { sessionStore } from '../api/session-store';
import { Field } from '../components/Field';
import { LogoImage } from '../features/header/Logo';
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

const TAGLINE = 'Find it, book it, be there.';

const HomeLogo = ({ className }: { className: string }) => (
  <Link to="/" aria-label="Bookit home" className="inline-block">
    <LogoImage alt="" className={className} />
  </Link>
);

/** A stage fills the screen; the form sits on it, with the logo beside it where there is room. */
function Layout({ title, about, children }: { title: string; about: string; children: ReactNode }) {
  return (
    <div className="dark-surface relative isolate flex min-h-dvh items-center justify-center bg-[#05070f] p-4 sm:p-8">
      <img src="/auth/stage.jpg" alt="" className="absolute inset-0 -z-10 size-full object-cover" />
      <div aria-hidden="true" className="absolute inset-0 -z-10 bg-black/35" />
      <div className="grid w-full max-w-md overflow-hidden rounded-[2rem] border border-white/20 shadow-2xl lg:max-w-4xl lg:grid-cols-[26rem_1fr]">
        <section className="auth-panel bg-[#101018]/90 p-6 backdrop-blur-xl sm:p-10">
          <HomeLogo className="-ml-3 h-14" />
          <p className="text-muted mt-1 text-sm lg:hidden">{TAGLINE}</p>
          <h1 className="mt-8 font-sans text-2xl font-semibold tracking-normal normal-case [font-stretch:100%]">
            {title}
          </h1>
          <p className="text-muted mt-1 mb-6 text-sm">{about}</p>
          {children}
        </section>
        <aside
          data-auth-showcase
          className="hidden flex-col items-center justify-center gap-4 border-l border-white/15 bg-white/5 p-10 text-center text-white lg:flex"
        >
          <LogoImage alt="" className="h-28 drop-shadow-2xl" />
          <p className="font-display text-3xl font-extrabold text-balance drop-shadow-lg">
            {TAGLINE}
          </p>
        </aside>
      </div>
    </div>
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
    <Layout title="Sign in" about="Welcome back. Your tickets are waiting.">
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
      <p className="text-muted mt-6 text-center text-sm">
        New here?{' '}
        <Link to="/register" className="font-semibold text-white underline">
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
      <Layout title="Check your email" about="One more step to finish.">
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
    <Layout title="Create your account" about="Concerts, movies, sport and more across India.">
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
        <p className="text-muted text-center text-xs">
          By creating an account you agree to our{' '}
          <Link to="/policies/terms-of-use" className="underline">
            Terms of use
          </Link>{' '}
          and{' '}
          <Link to="/policies/privacy" className="underline">
            Privacy policy
          </Link>
          .
        </p>
      </form>
      <p className="text-muted mt-6 text-center text-sm">
        Already registered?{' '}
        <Link to="/login" className="font-semibold text-white underline">
          Sign in
        </Link>
      </p>
    </Layout>
  );
}
