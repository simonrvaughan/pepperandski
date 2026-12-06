// Sample terrain elevation for every piste/lift vertex from the Copernicus DEM GLO-30
// (1°×1° tile N45 E006 covers all of Les 3 Vallées). Bilinear interpolation, metres.
//
//   node scripts/sample-elevation.mjs [path/to/tile.tif]
//     reads  data/osm/three-valleys-osm.json.gz
//     writes data/osm/three-valleys-elevation.json.gz   (key "lat,lon" at 5 dp -> metres)
//
// Copernicus DEM: © DLR e.V. 2010-2014 and © Airbus Defence and Space GmbH 2014-2018 provided
// under COPERNICUS by the European Union and ESA; all rights reserved. Free licence for any use.
// Tile from the AWS Open Data registry (copernicus-dem-30m).
import { readFileSync, writeFileSync, existsSync } from 'node:fs';
import { gzipSync, gunzipSync } from 'node:zlib';
import { fromArrayBuffer } from 'geotiff';

const TILE_URL = 'https://copernicus-dem-30m.s3.amazonaws.com/Copernicus_DSM_COG_10_N45_00_E006_00_DEM/Copernicus_DSM_COG_10_N45_00_E006_00_DEM.tif';
const tilePath = process.argv[2];
let buf;
if (tilePath && existsSync(tilePath)) buf = readFileSync(tilePath);
else {
  const res = await fetch(TILE_URL);
  if (!res.ok) throw new Error(`DEM tile HTTP ${res.status}`);
  buf = Buffer.from(await res.arrayBuffer());
}
const tiff = await fromArrayBuffer(buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.byteLength));
const img = await tiff.getImage();
const [W, H] = [img.getWidth(), img.getHeight()];
const [x0, y0] = img.getOrigin();
const [rx, ry] = img.getResolution();
const [band] = await img.readRasters();
const at = (c, r) => band[Math.min(H - 1, Math.max(0, r)) * W + Math.min(W - 1, Math.max(0, c))];
function sample(lon, lat) {
  const fx = (lon - x0) / rx - 0.5, fy = (lat - y0) / ry - 0.5;
  const c = Math.floor(fx), r = Math.floor(fy), tx = fx - c, ty = fy - r;
  const v = at(c, r) * (1 - tx) * (1 - ty) + at(c + 1, r) * tx * (1 - ty) + at(c, r + 1) * (1 - tx) * ty + at(c + 1, r + 1) * tx * ty;
  return Number.isFinite(v) && v > -100 ? Math.round(v) : null;
}
if (lonOutside(6.45) || lonOutside(6.8)) throw new Error('DEM tile does not cover the area');
function lonOutside(lon) { return lon < x0 || lon > x0 + rx * W; }

const osm = JSON.parse(gunzipSync(readFileSync('data/osm/three-valleys-osm.json.gz')));
const out = {};
for (const e of osm.elements) {
  if (e.type !== 'way' || !e.geometry || !(e.tags?.['piste:type'] || e.tags?.aerialway)) continue;
  for (const p of e.geometry) {
    const k = `${p.lat.toFixed(5)},${p.lon.toFixed(5)}`;
    if (!(k in out)) out[k] = sample(p.lon, p.lat);
  }
}
writeFileSync('data/osm/three-valleys-elevation.json.gz', gzipSync(JSON.stringify({
  meta: { retrievedAt: new Date().toISOString(), source: 'Copernicus DEM GLO-30 (tile N45 E006, AWS Open Data), bilinear', licence: 'Copernicus DEM licence (free use with attribution)', precision: 'lat,lon rounded to 5 dp' },
  elevation: out,
})));
console.log(`Sampled ${Object.keys(out).length} vertices`);
