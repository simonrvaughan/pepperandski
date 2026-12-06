import { Route, Routes } from 'react-router-dom';
import Layout from './components/Layout';
import HomePage from './pages/HomePage';
import RestaurantsPage from './pages/RestaurantsPage';
import ResortsPage from './pages/ResortsPage';
import RoutesPage from './pages/RoutesPage';
import WeatherPage from './pages/WeatherPage';
import WebcamsPage from './pages/WebcamsPage';
import RoutePlannerPage from './pages/RoutePlannerPage';
import NotFoundPage from './pages/NotFoundPage';

export default function App() {
  return (
    <Routes>
      <Route element={<Layout />}>
        <Route index element={<HomePage />} />
        <Route path="restaurants" element={<RestaurantsPage />} />
        <Route path="resorts" element={<ResortsPage />} />
        <Route path="routes" element={<RoutesPage />} />
        <Route path="weather" element={<WeatherPage />} />
        <Route path="webcams" element={<WebcamsPage />} />
        <Route path="planner" element={<RoutePlannerPage />} />
        <Route path="*" element={<NotFoundPage />} />
      </Route>
    </Routes>
  );
}
