import { NavLink, Outlet } from 'react-router-dom';

const links = [
  { to: '/', label: 'Home' },
  { to: '/resorts', label: 'Resorts' },
  { to: '/restaurants', label: 'Restaurants' },
  { to: '/routes', label: 'Ski routes' },
  { to: '/planner', label: 'Route planner' },
  { to: '/weather', label: 'Weather & lifts' },
  { to: '/webcams', label: 'Webcams' },
];

export default function Layout() {
  return (
    <div className="app">
      <header className="header">
        <span className="brand">Pepper and Ski</span>
        <nav>
          {links.map((l) => (
            <NavLink key={l.to} to={l.to} end={l.to === '/'}>
              {l.label}
            </NavLink>
          ))}
        </nav>
      </header>
      <main className="main">
        <Outlet />
      </main>
      <footer className="footer">
        Early development. Data marked <em>unverified</em> has not been checked and must not be relied on.
      </footer>
    </div>
  );
}
