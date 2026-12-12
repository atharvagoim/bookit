import { useQuery } from '@tanstack/react-query';
import { Link, useParams } from 'react-router';
import { api } from '../api/endpoints';
import { ErrorState, Loading } from '../components/states';

export function PoliciesPage() {
  const policies = useQuery({ queryKey: ['policies'], queryFn: api.policies });

  return (
    <section className="mx-auto max-w-3xl">
      <h1 className="mb-6 text-5xl">Policies</h1>
      {policies.isPending && <Loading label="Loading policies" />}
      {policies.isError && (
        <ErrorState error={policies.error} onRetry={() => void policies.refetch()} />
      )}
      <ul className="grid gap-4 sm:grid-cols-2">
        {policies.data?.map((policy) => (
          <li key={policy.slug} className="panel p-5">
            <Link to={`/policies/${policy.slug}`} className="text-lg font-bold underline">
              {policy.title}
            </Link>
            <p className="text-muted mt-1 text-sm">{policy.summary}</p>
          </li>
        ))}
      </ul>
    </section>
  );
}

export function PolicyPage() {
  const { slug = '' } = useParams();
  const policy = useQuery({ queryKey: ['policy', slug], queryFn: () => api.policy(slug) });

  if (policy.isPending) return <Loading label="Loading policy" />;
  if (policy.isError) {
    return <ErrorState error={policy.error} onRetry={() => void policy.refetch()} />;
  }
  // The documents use only a title, "##" headings and paragraphs; all of it is shown as text.
  const blocks = policy.data.markdown
    .split(/\n\s*\n/)
    .map((block) => block.trim())
    .filter((block) => block && !block.startsWith('# '));

  return (
    <article className="mx-auto max-w-2xl">
      <h1 className="mb-6 text-5xl">{policy.data.title}</h1>
      {blocks.map((block) =>
        block.startsWith('## ') ? (
          <h2 key={block} className="mt-8 mb-2 text-2xl">
            {block.slice(3)}
          </h2>
        ) : (
          <p key={block} className="mb-3 leading-relaxed">
            {block}
          </p>
        ),
      )}
      <Link to="/policies" className="mt-8 inline-block font-semibold underline">
        All policies
      </Link>
    </article>
  );
}
