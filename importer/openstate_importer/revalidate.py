"""Tell the web app(s) to drop cached data after publish (Architecture 5.2)."""

import urllib.error
import urllib.request

from .config import setting


def revalidate_web() -> list[str]:
    """POST to every URL in OPENSTATE_REVALIDATE_URLS (comma separated).

    Returns one line per URL describing the outcome. Failures are reported,
    not raised: the web falls back to refreshing its cache within an hour.
    """
    urls = [u.strip() for u in (setting("OPENSTATE_REVALIDATE_URLS") or "").split(",") if u.strip()]
    secret = setting("REVALIDATE_SECRET")
    if not urls:
        return ["web cache: OPENSTATE_REVALIDATE_URLS not set; pages refresh within an hour"]
    if not secret:
        return ["web cache: REVALIDATE_SECRET not set; pages refresh within an hour"]

    lines = []
    for url in urls:
        request = urllib.request.Request(url, method="POST", headers={"Authorization": f"Bearer {secret}"})
        try:
            with urllib.request.urlopen(request, timeout=15) as response:
                lines.append(f"web cache refreshed: {url} (HTTP {response.status})")
        except (urllib.error.URLError, OSError) as exc:
            lines.append(f"warning: could not refresh {url}: {exc}; pages refresh within an hour")
    return lines
