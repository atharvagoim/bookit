import { zodResolver } from '@hookform/resolvers/zod';
import { useMutation, useQuery } from '@tanstack/react-query';
import { useState, type ComponentProps, type ReactNode } from 'react';
import { useForm } from 'react-hook-form';
import { Link, Navigate, useLocation } from 'react-router';
import { z } from 'zod';
import { api } from '../api/endpoints';
import { sessionStore } from '../api/session-store';
import { Field } from '../components/Field';
import { Icon, type IconName } from '../components/Icon';
import { LogoImage } from '../features/header/Logo';
import { Notice } from '../components/states';
import { useSession } from '../features/auth/useSession';
import type { Session, User } from '../lib/types';

const email = z.email('Enter a valid email address');
const loginSchema = z.object({ email, password: z.string().min(1, 'Enter your password') });
const registerSchema = z.object({
  name: z.string().trim().min(2, 'Enter your name'),
  email,
  password: z.string().min(8, 'Use at least 8 characters').max(72),
  age: z
    .string()
    .min(1, 'Enter your age')
    .transform(Number)
    .pipe(
      z
        .number('Enter your age')
        .int('Enter your age')
        .min(13, 'You must be 13 or older')
        .max(120, 'Enter your age'),
    ),
  agree: z.boolean().refine(Boolean, 'Tick the box to agree'),
});

/** Where to go once a session exists: back to the page that asked for sign-in. */
function useReturnPath() {
  const state = useLocation().state as { from?: string } | null;
  const user = useSession()?.user;
  if (state?.from?.startsWith('/')) return state.from;
  // Someone trying the admin demo came to see the portal.
  return user?.demo && user.role === 'admin' ? '/admin' : '/events';
}

const start = (session: Session) => {
  sessionStore.set(session);
  sessionStore.remember();
};

const TAGLINE = 'Find it, book it, be there.';

const POLICIES = [
  ['Terms of use', 'terms-of-use'],
  ['Privacy policy', 'privacy'],
  ['Booking policy', 'booking'],
  ['Refunds', 'cancellation-and-refunds'],
];

/** A password box that can show what is being typed. */
function PasswordField({ error, ...input }: { error?: string } & ComponentProps<'input'>) {
  const [shown, setShown] = useState(false);
  return (
    <Field
      label="Password"
      error={error}
      icon="lock"
      after={
        <button
          type="button"
          // Not called "password": that is the name of the box beside it.
          aria-label={shown ? 'Hide characters' : 'Show characters'}
          onClick={() => setShown(!shown)}
          className="text-muted absolute top-1/2 right-1.5 grid size-9 -translate-y-1/2 cursor-pointer place-items-center rounded-full hover:text-white"
        >
          <Icon name={shown ? 'eyeOff' : 'eye'} />
        </button>
      }
    >
      <input {...input} className="input pr-12 pl-10" type={shown ? 'text' : 'password'} />
    </Field>
  );
}

/** `says` is for signing in; signing up asks for a tick instead. */
function Legal({ says }: { says: boolean }) {
  return (
    <div className="text-muted mt-8 border-t border-white/10 pt-5 text-center text-xs">
      {says && <p>By continuing you agree to the policies below.</p>}
      <nav aria-label="Legal" className="mt-2 flex flex-wrap justify-center gap-x-4 gap-y-1">
        {POLICIES.map(([name, slug]) => (
          <Link key={slug} to={`/policies/${slug}`} className="hover:text-white">
            {name}
          </Link>
        ))}
      </nav>
      <p className="mt-3">© {new Date().getFullYear()} Bookit</p>
    </div>
  );
}

const HomeLogo = ({ className }: { className: string }) => (
  <Link to="/" aria-label="Bookit home" className="inline-block">
    <LogoImage alt="" className={className} />
  </Link>
);

/** The stage fills the screen, with a see-through form over it and one logo at any width. */
function Layout({
  title,
  about,
  says = true,
  children,
}: {
  title: string;
  about: string;
  says?: boolean;
  children: ReactNode;
}) {
  const booking = (useLocation().state as { booking?: boolean } | null)?.booking;
  return (
    <div
      data-auth-card
      className="relative isolate grid min-h-dvh w-full lg:grid-cols-[minmax(28rem,2fr)_3fr]"
    >
      <img src="/auth/stage.jpg" alt="" className="absolute inset-0 -z-10 size-full object-cover" />
      <div aria-hidden="true" className="absolute inset-0 -z-10 bg-black/35" />
      <section className="auth-panel dark-surface flex flex-col justify-center bg-[#101018]/70 px-6 py-10 backdrop-blur-xl sm:px-10 lg:rounded-r-[2.5rem]">
        <div className="mx-auto w-full max-w-sm">
          {/* Only where there is no second panel to carry the logo. */}
          <div className="mb-8 lg:hidden">
            <HomeLogo className="h-11" />
            <p className="text-muted mt-3 text-sm">{TAGLINE}</p>
          </div>
          <h1 className="font-sans text-2xl font-semibold tracking-normal normal-case [font-stretch:100%]">
            {title}
          </h1>
          <p className="text-muted mt-1 mb-6 text-sm">{about}</p>
          {booking && (
            <p className="mb-6 rounded-xl bg-white/10 px-4 py-3 text-sm">
              You need an account to book. What you chose is kept for when you are back.
            </p>
          )}
          {children}
          <Legal says={says} />
        </div>
      </section>
      <aside
        data-auth-showcase
        className="hidden flex-col items-center justify-center gap-4 p-10 text-center text-white lg:flex"
      >
        <HomeLogo className="h-22 drop-shadow-2xl" />
        <p className="font-display text-3xl font-extrabold text-balance drop-shadow-lg">
          {TAGLINE}
        </p>
      </aside>
    </div>
  );
}

const DEMOS: { role: User['role']; name: string; icon: IconName }[] = [
  { role: 'customer', name: 'Try as a customer', icon: 'ticket' },
  { role: 'admin', name: 'Try as an admin', icon: 'grid' },
];

/** One click each. The password is the server's business; the browser never sees it. */
function TryDemo() {
  const offered = useQuery({
    queryKey: ['demo'],
    queryFn: api.hasDemo,
    retry: false,
    staleTime: Infinity,
  });
  const open = useMutation({ mutationFn: api.demo, onSuccess: start });
  if (!offered.data?.available) return null;

  return (
    <section aria-labelledby="demo" className="mt-6">
      <h2
        id="demo"
        className="text-muted flex items-center gap-3 font-sans text-xs font-normal tracking-normal normal-case [font-stretch:100%] before:h-px before:flex-1 before:bg-white/15 after:h-px after:flex-1 after:bg-white/15"
      >
        or look round with a demo account
      </h2>
      <div className="mt-4 grid gap-3 sm:grid-cols-2">
        {DEMOS.map(({ role, name, icon }) => (
          <button
            key={role}
            type="button"
            className="btn-secondary border-white/25 px-3 text-sm whitespace-nowrap text-white hover:border-white"
            disabled={open.isPending}
            onClick={() => open.mutate(role)}
          >
            <Icon name={icon} />
            {name}
          </button>
        ))}
      </div>
      {open.isError && (
        <div className="mt-3">
          <Notice tone="error">{open.error.message}</Notice>
        </div>
      )}
    </section>
  );
}

export function LoginPage() {
  const session = useSession();
  const returnPath = useReturnPath();
  const state: unknown = useLocation().state;
  const form = useForm({
    resolver: zodResolver(loginSchema),
    defaultValues: { email: '', password: '' },
  });
  const login = useMutation({
    mutationFn: api.login,
    onSuccess: start,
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
        <Field label="Email" icon="mail" error={errors.email?.message}>
          <input
            className="input pl-10"
            type="email"
            autoComplete="email"
            placeholder="you@example.com"
            {...form.register('email')}
          />
        </Field>
        <PasswordField
          error={errors.password?.message}
          autoComplete="current-password"
          placeholder="Your password"
          {...form.register('password')}
        />
        {login.isError && <Notice tone="error">{login.error.message}</Notice>}
        <button type="submit" className="btn-primary w-full" disabled={login.isPending}>
          {login.isPending ? 'Signing in…' : 'Sign in'}
        </button>
      </form>
      <TryDemo />
      <p className="text-muted mt-6 text-center text-sm">
        New here?{' '}
        <Link to="/register" state={state} className="font-semibold text-white hover:text-white/80">
          Create an account
        </Link>
      </p>
    </Layout>
  );
}

export function RegisterPage() {
  const session = useSession();
  const returnPath = useReturnPath();
  const state: unknown = useLocation().state;
  const form = useForm({
    resolver: zodResolver(registerSchema),
    defaultValues: { name: '', email: '', password: '', age: '', agree: false },
  });
  const register = useMutation({
    mutationFn: api.register,
    onSuccess: (result) => {
      if (!result.requiresEmailConfirmation) start(result);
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
        <Link to="/login" state={state} className="btn-primary w-full">
          Go to sign in
        </Link>
      </Layout>
    );
  }

  return (
    <Layout
      title="Create your account"
      about="Concerts, movies, sport and more across India."
      says={false}
    >
      <form
        noValidate
        className="space-y-4"
        // The tick is checked here and goes no further.
        onSubmit={form.handleSubmit(({ name, email, password, age }) =>
          register.mutate({ name, email, password, age }),
        )}
      >
        <Field label="Full name" icon="user" error={errors.name?.message}>
          <input
            className="input pl-10"
            autoComplete="name"
            placeholder="e.g. Priya Shah"
            {...form.register('name')}
          />
        </Field>
        <Field label="Email" icon="mail" error={errors.email?.message}>
          <input
            className="input pl-10"
            type="email"
            autoComplete="email"
            placeholder="you@example.com"
            {...form.register('email')}
          />
        </Field>
        <PasswordField
          error={errors.password?.message}
          autoComplete="new-password"
          placeholder="At least 8 characters"
          {...form.register('password')}
        />
        <Field label="Age" icon="calendar" error={errors.age?.message}>
          <input
            className="input pl-10"
            inputMode="numeric"
            placeholder="e.g. 27"
            maxLength={3}
            {...form.register('age')}
          />
        </Field>
        <div>
          <label className="flex cursor-pointer items-start gap-2.5 text-sm">
            <input
              type="checkbox"
              className="accent-brand mt-0.5 size-4 shrink-0"
              aria-invalid={Boolean(errors.agree)}
              {...form.register('agree')}
            />
            I agree to the policies below
          </label>
          {errors.agree && <p className="text-flame-dark mt-1 text-sm">{errors.agree.message}</p>}
        </div>
        {register.isError && <Notice tone="error">{register.error.message}</Notice>}
        <button type="submit" className="btn-primary w-full" disabled={register.isPending}>
          {register.isPending ? 'Creating account…' : 'Create account'}
        </button>
      </form>
      <p className="text-muted mt-6 text-center text-sm">
        Already registered?{' '}
        <Link to="/login" state={state} className="font-semibold text-white hover:text-white/80">
          Sign in
        </Link>
      </p>
    </Layout>
  );
}
