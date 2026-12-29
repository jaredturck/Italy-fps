"""Convert local working images to small, publishable WebP files.

Requires Pillow. Run from any directory with python3 tools/prepare_web_assets.py.
Original PNG and TIFF files remain untouched.
"""
from pathlib import Path
from PIL import Image

root = Path(__file__).resolve().parents[1]
map_png = root / "public/maps/map-1.png"
map_tiff = root / "images/map1.tiff"
map_source = map_png if map_png.exists() else map_tiff
if map_source.exists():
    with Image.open(map_source) as image:
        image.convert("RGB").save(root / "public/maps/map-1.webp", "WEBP", lossless=True, method=6)

for source in sorted((root / "public/architecture").glob("*.png")):
    with Image.open(source) as image:
        image.convert("RGB").save(source.with_suffix(".webp"), "WEBP", quality=88, method=6)
