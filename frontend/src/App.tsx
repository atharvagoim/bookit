import { Suspense } from 'react';
import { Link, Route, Routes } from 'react-router';
import { EmptyState, Loading } from './components/states';
import { RequireAdmin, RequireUser } from './features/auth/guards';
import { SessionGate } from './features/auth/SessionGate';
import { AppLayout } from './layouts/AppLayout';
import { EventsPage } from './pages/EventsPage';
import { pages } from './pages';
import { HomePage } from './pages/HomePage';

function NotFound() {
  return (
    <EmptyState title="Page not found">
      <Link to="/" className="btn-primary">
        Go home
      </Link>
    </EmptyState>
  );
}

export function App() {
  return (
    <SessionGate>
      <Suspense fallback={<Loading label="Loading" />}>
        <Routes>
          <Route element={<AppLayout />}>
            <Route index element={<HomePage />} />
            <Route path="login" element={<pages.Login />} />
            <Route path="register" element={<pages.Register />} />
            <Route path="credits" element={<pages.Credits />} />
            <Route path="policies" element={<pages.Policies />} />
            <Route path="policies/:slug" element={<pages.Policy />} />
            <Route path="events" element={<EventsPage />} />
            <Route path="events/:id" element={<pages.EventDetail />} />
            <Route element={<RequireUser />}>
              <Route path="account" element={<pages.Account />} />
              <Route path="bookings" element={<pages.MyBookings />} />
              <Route path="recommendations" element={<pages.Recommendations />} />
              <Route path="support" element={<pages.Support />} />
              <Route element={<RequireAdmin />}>
                <Route element={<pages.AdminLayout />}>
                  <Route path="admin" element={<pages.Overview />} />
                  <Route path="admin/events" element={<pages.Inventory />} />
                  <Route path="admin/banners" element={<pages.Banners />} />
                  <Route path="admin/analytics" element={<pages.Analytics />} />
                  <Route path="admin/insights" element={<pages.Insights />} />
                  <Route path="admin/bookings" element={<pages.AdminBookings />} />
                  <Route path="admin/events/new" element={<pages.EventEditor />} />
                  <Route path="admin/events/:id/edit" element={<pages.EventEditor />} />
                </Route>
              </Route>
            </Route>
            <Route path="*" element={<NotFound />} />
          </Route>
        </Routes>
      </Suspense>
    </SessionGate>
  );
}
