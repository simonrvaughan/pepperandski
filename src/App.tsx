import { lazy, Suspense } from 'react';
import { Route, Routes } from 'react-router-dom';
// Navigation (map library + routing) is loaded only when used.
const NavigatePage = lazy(() => import('./pages/NavigatePage'));
import Layout from './components/Layout';
import HomePage from './pages/HomePage';
import PisteMapPage from './pages/PisteMapPage';
import RestaurantsPage from './pages/RestaurantsPage';
import RestaurantPage from './pages/RestaurantPage';
import WeatherPage from './pages/WeatherPage';
import WebcamsPage from './pages/WebcamsPage';
import PlanMyDayPage from './pages/PlanMyDayPage';
import MyHolidayPage from './pages/MyHolidayPage';
import SettingsPage from './pages/SettingsPage';
import NotFoundPage from './pages/NotFoundPage';

export default function App() {
  return (
    <Routes>
      <Route element={<Layout />}>
        <Route index element={<HomePage />} />
        <Route path="navigate" element={<Suspense fallback={<p>Loading navigation…</p>}><NavigatePage /></Suspense>} />
        <Route path="map" element={<PisteMapPage />} />
        <Route path="restaurants" element={<RestaurantsPage />} />
        <Route path="restaurants/:id" element={<RestaurantPage />} />
        <Route path="weather" element={<WeatherPage />} />
        <Route path="webcams" element={<WebcamsPage />} />
        <Route path="plan" element={<PlanMyDayPage />} />
        <Route path="holiday" element={<MyHolidayPage />} />
        <Route path="settings" element={<SettingsPage />} />
        <Route path="*" element={<NotFoundPage />} />
      </Route>
    </Routes>
  );
}
