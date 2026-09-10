import { Outlet } from 'react-router-dom';

export default function Dashboard() {
  return (
    <div style={{ display: 'flex', minHeight: '100vh' }}>
      <aside style={{ width: '250px', background: '#f4f4f4', padding: '1rem' }}>
        <h2>Sidebar</h2>
        {/* Placeholder untuk navigasi sidebar */}
      </aside>
      <main style={{ flex: 1, padding: '1rem' }}>
        <Outlet />
      </main>
    </div>
  );
}
