import '@fontsource-variable/bricolage-grotesque/wdth.css';
import '@fontsource-variable/figtree';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { BrowserRouter } from 'react-router';
import { ApiError } from './api/client';
import { App } from './App';
import { pages } from './pages';
import './index.css';
import { initTheme } from './lib/theme';

// Before the first paint, so a dark visit does not flash white.
initTheme();

// Fetched while the visitor is looking at the list, so the next step feels instant.
window.addEventListener('load', () => {
  // If it fails, opening the page fetches it again.
  setTimeout(() => void pages.EventDetail.preload().catch(() => {}), 1500);
});

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      staleTime: 15_000,
      // Retrying a 4xx cannot succeed; retry only transient failures, once.
      retry: (count, error) =>
        count < 1 && !(error instanceof ApiError && error.status >= 400 && error.status < 500),
    },
  },
});

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <QueryClientProvider client={queryClient}>
      <BrowserRouter>
        <App />
      </BrowserRouter>
    </QueryClientProvider>
  </StrictMode>,
);
