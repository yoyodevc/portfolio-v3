"""Turns satellite data of Great Santa Cruz Island into src/lib/sea/coast.ts and src/lib/sea/reef.webp.

Not part of the build: the results are in the repository. To run it again:
    pip install numpy scipy scikit-image rasterio pillow
    python scripts/island.py

What it reads, all of it open data on Amazon S3:
- Sentinel-2 L2A, tile 51NUH. Every pass since 2022 without clouds over the island, and of those the
  24 with the least glare on the water. The middle value of each pixel leaves out waves and boats.
  Contains modified Copernicus Sentinel data 2022-2026.
- Canopy height, about 1 m a pixel, by Meta and the World Resources Institute (CC BY 4.0).
"""
import concurrent.futures as pool, json, os, re, urllib.request
from pathlib import Path
import numpy as np
import rasterio
from PIL import Image
from rasterio.transform import from_origin
from rasterio.warp import Resampling, reproject, transform, transform_bounds
from rasterio.windows import from_bounds
from scipy import ndimage
from skimage.measure import approximate_polygon, find_contours

os.environ.update(GDAL_DISABLE_READDIR_ON_OPEN='EMPTY_DIR', GDAL_HTTP_MAX_RETRY='3')
ROOT, UTM = Path(__file__).parent.parent, 'EPSG:32651'
BUCKET, TILE = 'https://sentinel-cogs.s3.us-west-2.amazonaws.com/', 'sentinel-s2-l2a-cogs/51/N/UH/'
CANOPY = 'https://dataforgood-fb-data.s3.amazonaws.com/forests/v1/alsgedi_global_v6_float/chm/132321321.tif'
WEST, SOUTH, EAST, NORTH = BOX = (393760, 757050, 398740, 761240)

# Where the south corner of the island comes to lie in the scene, and how far the map is turned (degrees, clockwise).
CORNER, AT, TURN = (396060, 758215), (-82, -236), 7
# The houses at the mouth of the lagoon, read off the picture: from the north-west to the south-east.
HOUSES = (397010, 759285), (397400, 759060)


def read(url, box=BOX):
    with rasterio.open('/vsicurl/' + url) as d:
        return d.read(1, window=from_bounds(*box, d.transform)), d


def passes():
    def folders(prefix):
        xml = urllib.request.urlopen(f'{BUCKET}?list-type=2&prefix={prefix}&delimiter=/', timeout=30).read().decode()
        return re.findall('<CommonPrefixes><Prefix>([^<]+)</Prefix>', xml)

    def cloudy(scene):
        try: return float(np.isin(read(f'{BUCKET}{scene}SCL.tif')[0], [0, 1, 3, 8, 9, 10]).mean())
        except rasterio.errors.RasterioIOError: return 1.0
    with pool.ThreadPoolExecutor(24) as ex:
        scenes = [s for found in ex.map(folders, [f'{TILE}{y}/{m}/' for y in range(2022, 2027) for m in range(1, 13)]) for s in found]
        clear = [s for s, c in sorted(zip(scenes, ex.map(cloudy, scenes)), key=lambda p: p[1]) if c < .004][:60]
        bands = np.stack(list(ex.map(lambda a: read(f'{BUCKET}{a[0]}{a[1]}.tif')[0] / 1e4, [(s, b) for s in clear for b in ('B02', 'B03', 'B04', 'B08')])))
    bands = bands.reshape(len(clear), 4, *bands.shape[1:]).astype('f4')
    calm = np.argsort(np.median(bands[:, 3, :60], axis=(1, 2)))[:24]
    print(len(scenes), 'passes,', len(clear), 'clear,', len(calm), 'used')
    return np.median(bands[calm], 0)


def to_scene(east, north):
    a = np.radians(TURN); e, n = np.asarray(east) - CORNER[0], np.asarray(north) - CORNER[1]
    return AT[0] + e * np.cos(a) + n * np.sin(a), AT[1] - (n * np.cos(a) - e * np.sin(a))


def to_map(x, z):
    a = np.radians(TURN); r, f = np.asarray(x) - AT[0], AT[1] - np.asarray(z)
    return CORNER[0] + r * np.cos(a) - f * np.sin(a), CORNER[1] + r * np.sin(a) + f * np.cos(a)


blue, green, red, infra = rgbn = passes()

# The waterline is where land starts to reflect more infrared than green.
fine = ndimage.zoom(ndimage.gaussian_filter((infra - green) / (infra + green), .35), 4, order=3, mode='nearest', grid_mode=True)
name, _ = ndimage.label(fine > 0)
island = ndimage.binary_fill_holes(name == np.argmax(np.bincount(name.ravel())[1:]) + 1)
island = ndimage.binary_opening(ndimage.binary_closing(island, iterations=5), iterations=5)
field = np.where(ndimage.binary_dilation(island, iterations=6), np.where(ndimage.binary_erosion(island, iterations=6), 1, fine), -1)
line = max(find_contours(field, 0), key=len)
line = approximate_polygon(line, 1.1)[:-1]
x, z = to_scene(WEST + (line[:, 1] + .5) * 2.5, NORTH - (line[:, 0] + .5) * 2.5)
coast = np.round(np.stack([x, z], 1)).astype(int)
area = abs(np.dot(x, np.roll(z, 1)) - np.dot(z, np.roll(x, 1))) / 2e6
print(len(coast), 'points,', round(area, 2), 'km2, from', coast.min(0), 'to', coast.max(0))

# A map over the scene: left, far edge, width, depth.
left, far = coast.min(0) - 360; right, near = coast.max(0) + 360
wide, deep = int(np.ceil((right - left) / 10) * 10), int(np.ceil((near - far) / 10) * 10)

# Height of the trees on a grid of 20 m.
CELL = 20
canopy, source = read(CANOPY, transform_bounds(UTM, 'EPSG:3857', *BOX))
gx, gz = np.meshgrid(left + CELL * (np.arange(wide // CELL) + .5), far + CELL * (np.arange(deep // CELL) + .5))
lon, lat = transform(UTM, 'EPSG:3857', *[v.ravel() for v in to_map(gx, gz)])
w, s, e, n = transform_bounds(UTM, 'EPSG:3857', *BOX)
row = np.clip((n - np.array(lat)) / source.res[1], 0, canopy.shape[0] - 1); col = np.clip((np.array(lon) - w) / source.res[0], 0, canopy.shape[1] - 1)
high = ndimage.percentile_filter(canopy, 80, size=15)[::1, ::1][row.astype(int), col.astype(int)].reshape(gx.shape).astype(float)


def sample(band, x, z, order=1):
    e, n = to_map(x, z)
    return ndimage.map_coordinates(band, [(NORTH - n) / 10 - .5, (e - WEST) / 10 - .5], order=order, mode='nearest')


ndvi = (infra - red) / (infra + red)
leafy = sample(ndvi, gx, gz)
high = np.where(leafy > .62, np.maximum(high, 3), np.where(leafy < .3, 0, high))  # low mangrove that the height model misses

# What the satellite sees of the water and the reef, as a small picture.
px, pz = np.meshgrid(left + 10 * (np.arange(wide // 10) + .5), far + 10 * (np.arange(deep // 10) + .5))
picture = np.stack([sample(ndimage.median_filter(b, 3), px, pz) for b in (red, green, blue)], -1)
Image.fromarray((np.sqrt(np.clip(picture * 3.2, 0, 1)) * 255).round().astype('u1')).save(ROOT / 'src/lib/sea/reef.webp', quality=88, method=6)

steps = np.diff(coast, axis=0, prepend=[[0, 0]])
rows = [''.join(chr(48 + int(round(v))) for v in r).rstrip('0') for r in high]
(ROOT / 'src/lib/sea/coast.ts').write_text(f'''// Great Santa Cruz Island, measured from space. Written by scripts/island.py; do not edit by hand.
// Contains modified Copernicus Sentinel data 2022-2026. Tree heights: Meta and World Resources Institute, CC BY 4.0.

/** The piece of the scene that the maps cover, in metres: left, far edge, width, depth. */
export const AREA = [{left}, {far}, {wide}, {deep}] as const;
/** The waterline at real size, {len(coast)} points. Each is a step in metres from the one before. */
export const COAST = {json.dumps(' '.join(f'{a},{b}' for a, b in steps))};
/** Height of the trees in metres on a grid of {CELL} m, one letter each, starting at "0". */
export const CANOPY = {json.dumps(rows, separators=(',', chr(10)+'  ')).replace('["', '[' + chr(10) + '  "').replace('"]', '",' + chr(10) + ']')};
export const CELL = {CELL};
/** Where the village stands: from x and z, to x and z. */
export const VILLAGE = {json.dumps([round(float(v)) for p in HOUSES for v in to_scene(*p)])} as const;
''', newline='\n')
print('area', left, far, wide, deep, 'reef.webp', (ROOT / 'src/lib/sea/reef.webp').stat().st_size)
