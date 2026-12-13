import { Icon } from '../../components/Icon';
import { NavLink } from 'react-router';

const tab = ({ isActive }: { isActive: boolean }) =>
  `border-b-2 px-1 pb-2 font-semibold ${isActive ? 'border-ink' : 'text-muted hover:text-ink border-transparent'}`;

export function AdminNav() {
  return (
    <nav
      aria-label="Admin sections"
      className="border-line mb-6 flex gap-4 overflow-x-auto border-b sm:gap-6"
    >
      <NavLink to="/admin" end className={tab}>
        <Icon name="grid" className="mr-1.5" />
        Inventory
      </NavLink>
      <NavLink to="/admin/bookings" className={tab}>
        <Icon name="ticket" className="mr-1.5" />
        Bookings
      </NavLink>
      <NavLink to="/admin/banners" className={tab}>
        <Icon name="image" className="mr-1.5" />
        Banners
      </NavLink>
      <NavLink to="/admin/analytics" className={tab}>
        <Icon name="chart" className="mr-1.5" />
        Analytics
      </NavLink>
      <NavLink to="/admin/insights" className={tab}>
        <Icon name="sparkle" className="mr-1.5" />
        Insights
      </NavLink>
    </nav>
  );
}
