import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { useNavigate, useParams } from 'react-router';
import { apiUrl } from '../../api/client';
import { api } from '../../api/endpoints';
import { ErrorState, Loading } from '../../components/states';
import { CoverPicker } from '../../features/admin/CoverPicker';
import { EventForm } from '../../features/admin/EventForm';
import { toPayload, type EventFormValues } from '../../features/admin/event-form.schema';
import { imageFor } from '../../lib/artwork';
import { toLocalInput } from '../../lib/format';

export function EventEditorPage() {
  const { id } = useParams();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const existing = useQuery({
    queryKey: ['event', id],
    queryFn: () => api.event(id!),
    enabled: Boolean(id),
  });

  const [picked, setPicked] = useState<File>();
  const changeCover = useMutation({
    mutationFn: (file: File | null) => (file ? api.setCover(id!, file) : api.removeCover(id!)),
    onSuccess: () => queryClient.invalidateQueries(),
  });

  const save = useMutation({
    mutationFn: (values: EventFormValues) => {
      const payload = toPayload(values);
      if (!id) {
        return api
          .createEvent({ ...payload, totalSeats: Number(values.totalSeats) })
          .then(async (created) => {
            // The event exists by now; a failed cover can be added from its edit page.
            if (picked) await api.setCover(created.id, picked).catch(() => {});
            return created;
          });
      }
      // The picker only has minute precision; do not "change" a time nobody touched.
      const stored = existing.data!.eventDate;
      if (values.eventDate === toLocalInput(stored)) payload.eventDate = stored;
      return api.updateEvent(id, payload);
    },
    onSuccess: async () => {
      await queryClient.invalidateQueries();
      await navigate('/admin');
    },
  });

  if (id && existing.isPending) return <Loading label="Loading event" />;
  if (id && existing.isError) return <ErrorState error={existing.error} />;

  return (
    <section className="mx-auto max-w-3xl">
      <h1 className="mb-6 text-3xl font-extrabold">{id ? 'Edit event' : 'New event'}</h1>
      <div className="mb-6">
        {id ? (
          <CoverPicker
            cover={existing.data?.cover}
            current={
              existing.data!.cover
                ? apiUrl(existing.data!.cover)
                : imageFor(existing.data!.eventCode, existing.data!.category, existing.data!.name)
            }
            busy={changeCover.isPending}
            error={changeCover.error}
            onPick={(file) => changeCover.mutate(file)}
            onRemove={() => changeCover.mutate(null)}
          />
        ) : (
          <CoverPicker chosen={picked?.name} onPick={setPicked} />
        )}
      </div>
      <EventForm
        event={id ? existing.data : undefined}
        onSubmit={(values) => save.mutate(values)}
        error={save.error}
        saving={save.isPending}
      />
    </section>
  );
}
