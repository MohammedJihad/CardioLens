"""Request protection for the public, stateless CardioLens API.

Pure-ASGI middleware with no extra dependencies:

* **Body-size cap**: rejects bodies above ``MAX_BODY_BYTES`` with 413, whether or
  not the client sends ``Content-Length``. The /predict body is under 300 bytes.
* **Per-client rate limit**: sliding 60-second window on ``POST /predict``,
  ``RATE_LIMIT_PER_MINUTE`` requests per client address, 429 with ``Retry-After``.
  Only a client address and request timestamps are held in memory for at most
  one window. **Request bodies (medical inputs) are never stored or logged.** The
  table is size-bounded, so a flood of distinct addresses cannot grow it forever.
* **Security headers** on every response; ``Cache-Control: no-store`` everywhere,
  because a score must never be cached by a proxy or browser.

Behind a reverse proxy (Render, Fly, …) run uvicorn with ``--proxy-headers`` so
the client address is the real caller rather than the proxy.
This is basic abuse protection for a free-tier demo, not a DDoS defence; a real
deployment would add a gateway/WAF limit in front.
"""
from __future__ import annotations

import json
import os
import threading
import time
from collections import OrderedDict, deque

MAX_BODY_BYTES = int(os.environ.get("MAX_BODY_BYTES", "4096"))
RATE_LIMIT_PER_MINUTE = int(os.environ.get("RATE_LIMIT_PER_MINUTE", "30"))
RATE_LIMITED_PATHS = {("POST", "/predict")}
WINDOW_SECONDS = 60.0
MAX_TRACKED_CLIENTS = 10_000

SECURITY_HEADERS = [
    (b"x-content-type-options", b"nosniff"),
    (b"x-frame-options", b"DENY"),
    (b"referrer-policy", b"no-referrer"),
    (b"cache-control", b"no-store"),
    (b"cross-origin-resource-policy", b"same-site"),
]


async def _send_json(send, status: int, payload: dict, extra_headers=()) -> None:
    body = json.dumps(payload).encode()
    headers = [(b"content-type", b"application/json"),
               (b"content-length", str(len(body)).encode()), *SECURITY_HEADERS, *extra_headers]
    await send({"type": "http.response.start", "status": status, "headers": headers})
    await send({"type": "http.response.body", "body": body})


class SlidingWindowLimiter:
    """Thread-safe per-key sliding-window counter with a bounded key table."""

    def __init__(self, limit: int, window: float = WINDOW_SECONDS,
                 max_keys: int = MAX_TRACKED_CLIENTS, clock=time.monotonic):
        self.limit, self.window, self.max_keys, self.clock = limit, window, max_keys, clock
        self._hits: OrderedDict[str, deque] = OrderedDict()
        self._lock = threading.Lock()

    def check(self, key: str) -> float:
        """Record a hit. Returns 0 if allowed, else seconds until the next slot."""
        now = self.clock()
        with self._lock:
            hits = self._hits.pop(key, None) or deque()
            while hits and now - hits[0] >= self.window:
                hits.popleft()
            if len(hits) >= self.limit:
                self._hits[key] = hits
                return max(1.0, self.window - (now - hits[0]))
            hits.append(now)
            self._hits[key] = hits                      # most recently used goes last
            while len(self._hits) > self.max_keys:
                self._hits.popitem(last=False)          # evict least recently used
            return 0.0

    def reset(self) -> None:
        with self._lock:
            self._hits.clear()


# Process-wide limiter (one uvicorn worker = one table). Tests call LIMITER.reset().
LIMITER = SlidingWindowLimiter(RATE_LIMIT_PER_MINUTE)


class ProtectionMiddleware:
    def __init__(self, app, limiter: SlidingWindowLimiter | None = None,
                 max_body: int = MAX_BODY_BYTES):
        self.app = app
        self.limiter = limiter or LIMITER
        self.max_body = max_body

    async def __call__(self, scope, receive, send):
        if scope["type"] != "http":
            return await self.app(scope, receive, send)

        # 1) Declared body too large -> reject before reading anything.
        headers = dict(scope.get("headers") or [])
        declared = headers.get(b"content-length")
        if declared is not None:
            try:
                if int(declared) > self.max_body:
                    return await _send_json(send, 413, {"detail": "Request body too large."})
            except ValueError:
                return await _send_json(send, 400, {"detail": "Invalid Content-Length."})

        # 2) Rate limit the scoring endpoint per client.
        if (scope["method"], scope["path"]) in RATE_LIMITED_PATHS:
            client = (scope.get("client") or ("unknown", 0))[0]
            wait = self.limiter.check(client)
            if wait:
                return await _send_json(
                    send, 429, {"detail": "Too many requests. Please wait a moment and try again."},
                    [(b"retry-after", str(int(wait + 0.999)).encode())])

        # 3) Enforce the cap on streamed/chunked bodies too.
        received = 0

        async def capped_receive():
            nonlocal received
            message = await receive()
            if message["type"] == "http.request":
                received += len(message.get("body", b""))
                if received > self.max_body:
                    raise _BodyTooLarge()
            return message

        # 4) Add security headers to every response.
        async def send_with_headers(message):
            if message["type"] == "http.response.start":
                existing = {k.lower() for k, _ in message.get("headers", [])}
                message["headers"] = list(message.get("headers", [])) + [
                    h for h in SECURITY_HEADERS if h[0] not in existing]
            await send(message)

        try:
            await self.app(scope, capped_receive, send_with_headers)
        except _BodyTooLarge:
            await _send_json(send, 413, {"detail": "Request body too large."})


class _BodyTooLarge(Exception):
    pass
