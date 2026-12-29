"""Keeps the web app's daily market signals fresh: asks it for one slice at a time until the day is complete, then
checks again every half hour, so a new Toronto day starts by itself. The web app does the collecting and stores each
slice, so a restart of either side goes on where it stopped. Run: python -m app.collect_signals"""
import logging
import time

import httpx

from . import config

ENDPOINT = "/api/internal/signals"
IDLE_SECONDS = 30 * 60
RETRY_SECONDS = 5 * 60
SLICE_TIMEOUT = 150

log = logging.getLogger("collect_signals")


def next_wait(client: httpx.Client) -> float:
    """Asks for one slice. Returns the seconds to wait before the next call: 0 while the day is incomplete."""
    try:
        response = client.post(config.web_url() + ENDPOINT, headers={"x-internal-token": config.env("INTERNAL_API_TOKEN")})
        response.raise_for_status()
        progress = response.json()
    except (httpx.HTTPError, ValueError) as exc:
        log.error("daily signals failed, next try in %d min: %s", RETRY_SECONDS // 60, exc)
        return RETRY_SECONDS
    log.info("daily signals %s: %s/%s", progress["date"], progress["done"], progress["total"])
    return IDLE_SECONDS if progress["complete"] else 0


def main() -> None:
    logging.basicConfig(level=logging.INFO, format="%(asctime)s %(levelname)s %(message)s")
    logging.getLogger("httpx").setLevel(logging.WARNING)
    with httpx.Client(timeout=SLICE_TIMEOUT) as client:
        while True:
            time.sleep(next_wait(client))


if __name__ == "__main__":
    main()
