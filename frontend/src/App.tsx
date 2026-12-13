import { Link, Route, Routes } from 'react-router';
import { EmptyState } from './components/states';
import { RequireAdmin, RequireUser } from './features/auth/guards';
import { SessionGate } from './features/auth/SessionGate';
import { AdminLayout } from './layouts/AdminLayout';
import { AppLayout } from './layouts/AppLayout';
import { AnalyticsPage } from './pages/admin/AnalyticsPage';
import { CreditsPage } from './pages/CreditsPage';
import { BannersPage } from './pages/admin/BannersPage';
import { BookingsOverviewPage } from './pages/admin/BookingsOverviewPage';
import { EventEditorPage } from './pages/admin/EventEditorPage';
import { InsightsPage } from './pages/admin/InsightsPage';
import { InventoryPage } from './pages/admin/InventoryPage';
import { OverviewPage } from './pages/admin/OverviewPage';
import { LoginPage, RegisterPage } from './pages/AuthPages';
import { EventDetailPage } from './pages/EventDetailPage';
import { EventsPage } from './pages/EventsPage';
import { HomePage } from './pages/HomePage';
import { AccountPage } from './pages/AccountPage';
import { MyBookingsPage } from './pages/MyBookingsPage';
import { PoliciesPage, PolicyPage } from './pages/PolicyPages';
import { RecommendationsPage } from './pages/RecommendationsPage';
import { SupportPage } from './pages/SupportPage';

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
      <Routes>
        <Route element={<AppLayout />}>
          <Route index element={<HomePage />} />
          <Route path="login" element={<LoginPage />} />
          <Route path="register" element={<RegisterPage />} />
          <Route path="credits" element={<CreditsPage />} />
          <Route path="policies" element={<PoliciesPage />} />
          <Route path="policies/:slug" element={<PolicyPage />} />
          <Route element={<RequireUser />}>
            <Route path="events" element={<EventsPage />} />
            <Route path="events/:id" element={<EventDetailPage />} />
            <Route path="account" element={<AccountPage />} />
            <Route path="bookings" element={<MyBookingsPage />} />
            <Route path="recommendations" element={<RecommendationsPage />} />
            <Route path="support" element={<SupportPage />} />
            <Route element={<RequireAdmin />}>
              <Route element={<AdminLayout />}>
                <Route path="admin" element={<OverviewPage />} />
                <Route path="admin/events" element={<InventoryPage />} />
                <Route path="admin/banners" element={<BannersPage />} />
                <Route path="admin/analytics" element={<AnalyticsPage />} />
                <Route path="admin/insights" element={<InsightsPage />} />
                <Route path="admin/bookings" element={<BookingsOverviewPage />} />
                <Route path="admin/events/new" element={<EventEditorPage />} />
                <Route path="admin/events/:id/edit" element={<EventEditorPage />} />
              </Route>
            </Route>
          </Route>
          <Route path="*" element={<NotFound />} />
        </Route>
      </Routes>
    </SessionGate>
  );
}
