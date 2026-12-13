import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { api } from '../../api/endpoints';
import { ErrorState, Loading, Notice } from '../../components/states';
import { AdminNav } from './AdminNav';
import { BannerImage } from '../../features/admin/BannerImage';
import { EventPicker } from '../../features/admin/EventPicker';
import { BannerSlide } from '../../features/events/BannerSlide';

// Mirrors the API limit in banners.ts.
const MAX_BANNERS = 5;

export function BannersPage() {
  const queryClient = useQueryClient();
  const [changing, setChanging] = useState<string | null>(null);
  const list = useQuery({ queryKey: ['banners', 'admin'], queryFn: api.adminBanners });
  // Every action is one request, after which the list is read again.
  const act = useMutation({
    mutationFn: (run: () => Promise<unknown>) => run(),
    onSettled: () => queryClient.invalidateQueries({ queryKey: ['banners'] }),
  });

  return (
    <section>
      <h1 className="mb-4 text-3xl font-extrabold">Home page banners</h1>
      <AdminNav />
      <p className="text-muted mb-4 text-sm">
        Banners slide one after another in this order. Without any, the home page shows an event
        coming soon. An image of your own should be wide (16:9); without one the banner is made from
        the event’s cover.
      </p>
      {act.isError && <Notice tone="error">{act.error.message}</Notice>}
      {list.isPending ? (
        <Loading label="Loading banners" />
      ) : list.isError ? (
        <ErrorState error={list.error} onRetry={() => void list.refetch()} />
      ) : (
        <div className="space-y-4">
          {list.data.map((banner, index) => (
            <div
              key={banner.id}
              role="group"
              aria-label={`Banner ${index + 1}: ${banner.event.name}`}
              className="panel grid gap-4 p-4 md:grid-cols-[20rem_1fr]"
            >
              {/* A preview, not a link to follow from here. */}
              <div inert>
                <BannerSlide event={banner.event} image={banner.image} />
              </div>
              <div className="space-y-3">
                <p className="font-bold">{banner.event.name}</p>
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    className="btn-secondary"
                    onClick={() => setChanging(changing === banner.id ? null : banner.id)}
                  >
                    Change event
                  </button>
                  <BannerImage
                    hasImage={Boolean(banner.image)}
                    busy={act.isPending}
                    onPick={(file) => act.mutate(() => api.setBannerImage(banner.id, file))}
                    onRemove={() => act.mutate(() => api.removeBannerImage(banner.id))}
                  />
                  <button
                    type="button"
                    className="btn-secondary"
                    disabled={index === 0}
                    onClick={() => act.mutate(() => api.moveBanner(banner.id, 'up'))}
                  >
                    Move up
                  </button>
                  <button
                    type="button"
                    className="btn-secondary"
                    disabled={index === list.data.length - 1}
                    onClick={() => act.mutate(() => api.moveBanner(banner.id, 'down'))}
                  >
                    Move down
                  </button>
                  <button
                    type="button"
                    className="btn-secondary text-flame-dark"
                    onClick={() => act.mutate(() => api.removeBanner(banner.id))}
                  >
                    Delete banner
                  </button>
                </div>
                {changing === banner.id && (
                  <EventPicker
                    onPick={(eventId) => {
                      setChanging(null);
                      act.mutate(() => api.changeBanner(banner.id, eventId));
                    }}
                  />
                )}
              </div>
            </div>
          ))}
          {list.data.length >= MAX_BANNERS ? (
            <p className="text-muted text-sm">The home page shows five banners at most.</p>
          ) : (
            <div role="group" aria-label="Add a banner" className="panel space-y-3 p-4">
              <p className="font-bold">Add a banner</p>
              <EventPicker onPick={(eventId) => act.mutate(() => api.addBanner(eventId))} />
            </div>
          )}
        </div>
      )}
    </section>
  );
}
