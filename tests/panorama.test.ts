import { describe, expect, it } from 'vitest';
import cal from '../src/data/panorama-calibration.json';
import { fitPanorama, panorama } from '../src/services/panorama';

describe('official panorama calibration', () => {
  it('stays close to its own control points', () => {
    for (const p of cal.points) {
      const q = panorama.toImage(p.lat, p.lon);
      expect(Math.hypot(q.x - p.x, q.y - p.y)).toBeLessThan(100); // smoothed fit tolerates hand-reading error
    }
  });
  it('predicts held-out interior points to within about 2.5% of the image width', () => {
    const errs = cal.points.map((p, i) => {
      const f = fitPanorama(cal.points.filter((_, j) => j !== i), 6000, 3147);
      const q = f.toImage(p.lat, p.lon);
      return Math.hypot(q.x - p.x, q.y - p.y);
    }).sort((a, b) => a - b);
    expect(errs[Math.floor(errs.length / 2)]).toBeLessThan(150);
  });
  it('flags positions far outside the calibrated area', () => {
    expect(panorama.toImage(45.43, 6.63).inside).toBe(false); // Courchevel 1650 area (not calibrated)
    expect(panorama.toImage(45.3194, 6.5349).inside).toBe(true); // La Croisette
  });
});
