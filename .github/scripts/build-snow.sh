#!/usr/bin/env bash
set -euo pipefail
pip install omfiles==1.2.0 numpy fsspec aiohttp requests netCDF4 shapely pyproj
node --input-type=module -e 'import {snowCells} from "./snow-cells.mjs";console.log(JSON.stringify(snowCells))' > snow-points.json
python -u snow.py "$1"
node snow-map.mjs
