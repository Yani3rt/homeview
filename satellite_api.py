"""Cache two synchronized Florida Keys loops from one GOES East scan."""
import logging
import os
import re
from datetime import datetime, timezone
import threading
import time
import urllib.request
from email.utils import parsedate_to_datetime
from io import BytesIO

from PIL import Image

import config

SOURCE = "https://cdn.star.nesdis.noaa.gov/GOES19/ABI/SECTOR/car/GEOCOLOR/4000x4000.jpg"
INTERVAL = 600


def history(scale):
    folder = config.data_dir() / ("satellite-" + scale)
    folder.mkdir(exist_ok=True)
    return folder


def frames(scale):
    return sorted(int(p.stem) for p in history(scale).glob("*.jpg") if p.stem.isdecimal())


def latest_scan():
    # NOAA filenames encode observation time (UTC year, day of year, hour, minute).
    base = SOURCE.rsplit("/", 1)[0] + "/"
    with urllib.request.urlopen(base, timeout=10) as index:
        scans = re.findall(rb'href="(\d{11})_GOES19-ABI-car-GEOCOLOR-4000x4000.jpg"', index.read())
    scan = max(scans).decode()
    stamp = datetime.strptime(scan, "%Y%j%H%M").replace(tzinfo=timezone.utc)
    return base + scan + "_GOES19-ABI-car-GEOCOLOR-4000x4000.jpg", int(stamp.timestamp())


def refresh():
    try:
        url, scan = latest_scan()
    except (OSError, ValueError):
        url, scan = SOURCE, None
    with urllib.request.urlopen(url, timeout=30) as response:
        stamp = scan or int(parsedate_to_datetime(response.headers["Last-Modified"]).timestamp())
        paths = [history(scale) / f"{stamp}.jpg" for scale in ("loop", "wide")]
        if all(path.exists() for path in paths):
            return
        with Image.open(BytesIO(response.read())) as image:
            # Key West lies near (380, 1282) in the fixed Caribbean sector.
            if image.size != (4000, 4000):
                raise ValueError("Unexpected NOAA sector dimensions")
            local = image.crop((0, 960, 1024, 1600))
            wide = image.crop((0, 642, 2048, 1922)).reduce(2)
    for path, crop in zip(paths, (local, wide)):
        tmp = path.with_suffix(".tmp")
        crop.save(tmp, "JPEG", quality=87, optimize=True)
        os.utime(tmp, (stamp, stamp))
        tmp.replace(path)
    for scale in ("loop", "wide"):
        for old in frames(scale)[:-24]:
            (history(scale) / f"{old}.jpg").unlink()


def _poll():
    while True:
        try:
            refresh()
        except Exception:
            logging.exception("Satellite refresh failed, keeping previous image")
        time.sleep(INTERVAL)


def start():
    threading.Thread(target=_poll, name="satellite", daemon=True).start()


def dispatch_get(handler, route):
    if route == "/api/satellite-loop":
        dates = sorted(set(frames("loop")).intersection(frames("wide")))[-24:]
        handler._json([t for t in dates if dates[-1] - t < 24 * INTERVAL])
        return True
    frame = re.fullmatch(r"/api/satellite-(loop|wide)/([0-9]{10}\.jpg)", route)
    if not frame:
        return False
    try:
        body = (history(frame[1]) / frame[2]).read_bytes()
    except FileNotFoundError:
        handler._json({"error": "Image expired"}, 404)
        return True
    handler.send_response(200)
    handler.send_header("Content-Type", "image/jpeg")
    handler.send_header("Content-Length", str(len(body)))
    handler.send_header("Cache-Control", "private, max-age=14400, immutable")
    handler.end_headers()
    handler.wfile.write(body)
    return True
