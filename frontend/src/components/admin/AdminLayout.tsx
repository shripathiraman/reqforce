import { Outlet } from 'react-router-dom';

export function AdminLayout() {
  return (
    <div className="space-y-4">
      <Outlet />
    </div>
  );
}
