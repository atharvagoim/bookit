import { lazyPage } from '../lib/lazy-page';

/**
 * Every page but the two that visitors land on. Each is its own download, so nobody fetches the
 * admin portal, the forms or the checkout before they need them.
 */
export const pages = {
  EventDetail: lazyPage(() => import('./EventDetailPage'), 'EventDetailPage'),
  Login: lazyPage(() => import('./AuthPages'), 'LoginPage'),
  Register: lazyPage(() => import('./AuthPages'), 'RegisterPage'),
  Account: lazyPage(() => import('./AccountPage'), 'AccountPage'),
  MyBookings: lazyPage(() => import('./MyBookingsPage'), 'MyBookingsPage'),
  Recommendations: lazyPage(() => import('./RecommendationsPage'), 'RecommendationsPage'),
  Support: lazyPage(() => import('./SupportPage'), 'SupportPage'),
  Policies: lazyPage(() => import('./PolicyPages'), 'PoliciesPage'),
  Policy: lazyPage(() => import('./PolicyPages'), 'PolicyPage'),
  Credits: lazyPage(() => import('./CreditsPage'), 'CreditsPage'),
  AdminLayout: lazyPage(() => import('../layouts/AdminLayout'), 'AdminLayout'),
  Overview: lazyPage(() => import('./admin/OverviewPage'), 'OverviewPage'),
  Inventory: lazyPage(() => import('./admin/InventoryPage'), 'InventoryPage'),
  EventEditor: lazyPage(() => import('./admin/EventEditorPage'), 'EventEditorPage'),
  AdminBookings: lazyPage(() => import('./admin/BookingsOverviewPage'), 'BookingsOverviewPage'),
  Banners: lazyPage(() => import('./admin/BannersPage'), 'BannersPage'),
  Analytics: lazyPage(() => import('./admin/AnalyticsPage'), 'AnalyticsPage'),
  Insights: lazyPage(() => import('./admin/InsightsPage'), 'InsightsPage'),
};
