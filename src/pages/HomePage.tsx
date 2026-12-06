import { Link } from 'react-router-dom';

export default function HomePage() {
  return (
    <section>
      <h1>Pepper and Ski</h1>
      <p>Find where to eat on the mountain, how to ski there, and what the weather and lifts are doing.</p>
      <ul>
        <li><Link to="/restaurants">Restaurants</Link> on and off the piste</li>
        <li><Link to="/planner">Route planner</Link>: how to ski to lunch at your level</li>
        <li><Link to="/weather">Weather and lift status</Link></li>
      </ul>
    </section>
  );
}
