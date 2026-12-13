import { use, type ComponentType } from 'react';

const RELOADED = 'bookit.reloaded';

/**
 * A new release removes the old page files, and opening the site afresh finds the new ones. Done
 * once a minute at most, so a file that is really missing cannot keep the page reloading.
 */
function reloadOnce() {
  try {
    if (Date.now() - Number(sessionStorage.getItem(RELOADED)) < 60_000) return false;
    sessionStorage.setItem(RELOADED, String(Date.now()));
  } catch {
    // Without storage there is no telling whether it was tried, so it is not.
    return false;
  }
  window.location.reload();
  return true;
}

const Failed = () => (
  <p role="alert" className="p-6 text-center">
    This page could not be loaded. Check your connection and refresh.
  </p>
);

/**
 * A page whose code is fetched when it is first shown. Unlike React's own `lazy`, it can be fetched
 * ahead of time with `preload`, after which it appears at once, without a loading state.
 */
export function lazyPage<Name extends string>(
  load: () => Promise<Record<Name, ComponentType>>,
  name: Name,
) {
  let Page: ComponentType | undefined;
  let fetching: Promise<void> | undefined;
  let opening: Promise<void> | undefined;

  const preload = () =>
    (fetching ??= load().then(
      (module) => {
        Page = module[name];
      },
      (error: unknown) => {
        // Forgotten, so that opening the page tries again.
        fetching = undefined;
        throw error;
      },
    ));

  const open = () =>
    (opening ??= preload().catch(() => {
      if (!reloadOnce()) Page = Failed;
    }));

  function LazyPage() {
    if (!Page) use(open());
    return Page ? <Page /> : null;
  }
  return Object.assign(LazyPage, { preload });
}
