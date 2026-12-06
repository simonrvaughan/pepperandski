import { useEffect } from 'react';
import { Link, NavLink, Outlet } from 'react-router-dom';
import Logo from './Logo';
import { useUserData } from '../state/userData';

export const NAV = [
  { to: '/', label: 'Home', icon: '⌂' },
  { to: '/navigate', label: 'Navigate', icon: '🧭' },
  { to: '/map', label: 'Piste map', icon: '🗺' },
  { to: '/restaurants', label: 'Restaurants', icon: '🍽' },
  { to: '/weather', label: 'Weather', icon: '⛅' },
  { to: '/webcams', label: 'Webcams', icon: '📷' },
  { to: '/plan', label: 'Plan my day', icon: '🧭' },
  { to: '/holiday', label: 'My holiday', icon: '🎿' },
  { to: '/settings', label: 'Settings', icon: '⚙' },
];

export default function Layout() {
  const { settings } = useUserData();

  useEffect(() => {
    const root = document.documentElement;
    if (settings.theme === 'system') delete root.dataset.theme;
    else root.dataset.theme = settings.theme;
  }, [settings.theme]);

  return (
    <div className="app">
      <header className="header">
        <Link to="/" className="brand" aria-label="PepperandSki home">
          <Logo />
          <span>
            <span className="brand-name">
              Pepper<span className="brand-and">and</span>Ski
            </span>
            <span className="brand-tagline">Ski · Eat · Explore</span>
          </span>
        </Link>
        {settings.adminMode && <span className="admin-pill">Edit mode</span>}
      </header>
      <nav className="nav" aria-label="Main">
        {NAV.map((l) => (
          <NavLink key={l.to} to={l.to} end={l.to === '/'}>
            <span aria-hidden="true">{l.icon}</span> {l.label}
          </NavLink>
        ))}
      </nav>
      <main className="main">
        <Outlet />
      </main>
      <footer className="footer">
        Information marked <em>official</em> comes from the restaurant or resort and has not yet been checked in person.
        Anything marked <em>unverified</em> or <em>conflicting</em> must be checked before relying on it. Routes are planning
        routes over OpenStreetMap data (© OpenStreetMap contributors, ODbL) unless marked live; lift status is not live yet.
      </footer>
    </div>
  );
}
