#!/usr/bin/env python3
"""Shared headless-browser & static-server verification harness (protected path).

Eliminates duplicated ConfinedHandler, browser launch boilerplate, and DOM/layout
inspection helpers across verify-browser.py, capture-reel.py, and calibration tools.
"""
from __future__ import annotations

import functools
import http.server
import os
import re
import threading
import urllib.parse
from pathlib import Path
from typing import Any

MIME_MAP = {
    ".html": "text/html; charset=utf-8",
    ".js": "application/javascript; charset=utf-8",
    ".mjs": "application/javascript; charset=utf-8",
    ".css": "text/css; charset=utf-8",
    ".json": "application/json; charset=utf-8",
    ".svg": "image/svg+xml",
    ".png": "image/png",
    ".jpg": "image/jpeg",
    ".jpeg": "image/jpeg",
    ".webp": "image/webp",
    ".wav": "audio/wav",
    ".ogg": "audio/ogg",
    ".mp3": "audio/mpeg",
    ".woff": "font/woff",
    ".woff2": "font/woff2",
    ".ttf": "font/ttf",
    ".otf": "font/otf",
    ".glsl": "text/plain; charset=utf-8",
    ".vert": "text/plain; charset=utf-8",
    ".frag": "text/plain; charset=utf-8",
    ".wasm": "application/wasm",
}

_BAD_PERCENT_RE = re.compile(r"%(?![0-9a-fA-F]{2})")


class _ConfinedRequestHandler(http.server.SimpleHTTPRequestHandler):
    extensions_map = {**http.server.SimpleHTTPRequestHandler.extensions_map, **MIME_MAP}

    def log_message(self, format: str, *args: Any) -> None:
        pass

    def _resolve_confined_path(self, raw_path: str) -> tuple[int, Path | None]:
        clean = raw_path.split("?", 1)[0].split("#", 1)[0]
        if _BAD_PERCENT_RE.search(clean):
            return (400, None)
        try:
            decoded = urllib.parse.unquote(clean, errors="strict")
        except UnicodeDecodeError:
            return (400, None)
        if "\x00" in decoded:
            return (400, None)
        if decoded == "/" or decoded == "":
            decoded = "/index.html"
        root = Path(self.directory).resolve()
        candidate = (root / decoded.lstrip("/")).resolve()
        if not candidate.is_relative_to(root):
            return (403, None)
        return (200, candidate)

    def translate_path(self, path: str) -> str:
        status, target = self._resolve_confined_path(path)
        root = Path(self.directory).resolve()
        if status != 200 or target is None:
            return str(root / f"__HTTP_{status}__")
        return str(target)

    def do_GET(self) -> None:
        status, target = self._resolve_confined_path(self.path)
        if status == 400:
            self.send_error(400, "Bad Request: malformed percent-encoding")
            return
        if status == 403 or target is None:
            self.send_error(403, "Forbidden")
            return
        super().do_GET()

    def do_HEAD(self) -> None:
        status, target = self._resolve_confined_path(self.path)
        if status == 400:
            self.send_error(400, "Bad Request: malformed percent-encoding")
            return
        if status == 403 or target is None:
            self.send_error(403, "Forbidden")
            return
        super().do_HEAD()


class ConfinedStaticServer:
    """Ephemeral localhost-only HTTP server confined strictly to `dist_dir`."""

    def __init__(self, dist_dir: Path | str) -> None:
        self.dist_dir = Path(dist_dir).resolve()
        self._httpd: http.server.ThreadingHTTPServer | None = None
        self._thread: threading.Thread | None = None
        self.port: int = 0

    @property
    def origin(self) -> str:
        return f"http://127.0.0.1:{self.port}"

    def start(self) -> str:
        handler = functools.partial(_ConfinedRequestHandler, directory=str(self.dist_dir))
        self._httpd = http.server.ThreadingHTTPServer(("127.0.0.1", 0), handler)
        self.port = int(self._httpd.server_address[1])
        self._thread = threading.Thread(target=self._httpd.serve_forever, daemon=True)
        self._thread.start()
        return self.origin

    def stop(self) -> None:
        if self._httpd is not None:
            self._httpd.shutdown()
            self._httpd.server_close()
            self._httpd = None

    def __enter__(self) -> ConfinedStaticServer:
        self.start()
        return self

    def __exit__(self, exc_type: Any, exc: Any, tb: Any) -> None:
        self.stop()


def launch_chromium(playwright: Any):
    """Launches headless Chromium/Chrome with SwiftShader WebGL2 support."""
    exe = "/usr/bin/google-chrome" if os.path.exists("/usr/bin/google-chrome") else None
    kwargs: dict[str, Any] = {
        "headless": True,
        "args": [
            "--no-sandbox",
            "--disable-setuid-sandbox",
            "--disable-dev-shm-usage",
            "--enable-unsafe-swiftshader",
        ],
    }
    if exe:
        kwargs["executable_path"] = exe
    return playwright.chromium.launch(**kwargs)


def build_golden_inputs(ticks: int, player_count: int = 1) -> list[dict[str, Any]]:
    """Bit-exact match of `buildGoldenInputs` in verify-replay-vault.mjs (rational_periodic_v1)."""
    inputs: list[dict[str, Any]] = []
    for t in range(ticks):
        players = []
        for p in range(player_count):
            phase = (t + p * 37) % 120
            if phase < 30:
                mx, my = 1, 0.25
            elif phase < 60:
                mx, my = -0.25, 1
            elif phase < 90:
                mx, my = -1, -0.5
            else:
                mx, my = 0.5, -0.75
            players.append(
                {
                    "moveX": mx,
                    "moveY": my,
                    "strike": ((t + p * 15) % 90) == 45,
                    "togglePause": p == 0 and (t == 160 or t == 165),
                    "restart": False,
                    "bandSelect": 0,
                    "interact": ((t + p * 11) % 60) == 0,
                    "startRun": False,
                    "draftCmd": None,
                }
            )
        inputs.append({"players": players})
    return inputs


MOCK_GAMEPAD_INIT_SCRIPT = """
(() => {
  const buttons = Array.from({ length: 16 }, () => ({ pressed: false, touched: false, value: 0 }));
  const pad = {
    id: 'SUNGLAZE Mock Standard Gamepad',
    index: 0,
    connected: true,
    timestamp: performance.now(),
    mapping: 'standard',
    axes: [0, 0, 0, 0],
    buttons,
  };
  window.__MOCK_GAMEPAD__ = {
    connected: true,
    pad,
    setButton(index, pressed) {
      if (index < 0 || index >= pad.buttons.length) return;
      pad.buttons[index] = { pressed: Boolean(pressed), touched: Boolean(pressed), value: pressed ? 1 : 0 };
      pad.timestamp = performance.now();
    },
    setAxis(index, value) {
      if (index < 0 || index >= pad.axes.length) return;
      pad.axes[index] = value;
      pad.timestamp = performance.now();
    },
    reset() {
      for (let i = 0; i < pad.buttons.length; i += 1) {
        pad.buttons[i] = { pressed: false, touched: false, value: 0 };
      }
      pad.axes = [0, 0, 0, 0];
      pad.timestamp = performance.now();
    },
  };
  Object.defineProperty(navigator, 'getGamepads', {
    configurable: true,
    value: () => (window.__MOCK_GAMEPAD__.connected ? [window.__MOCK_GAMEPAD__.pad] : []),
  });
})();
"""


def install_mock_gamepad(context_or_page: Any) -> None:
    """Installs deterministic navigator.getGamepads() mock before page scripts run."""
    context_or_page.add_init_script(MOCK_GAMEPAD_INIT_SCRIPT)


def press_gamepad_button(page: Any, button_index: int, hold_ms: int = 85, settle_ms: int = 75) -> None:
    """Presses and releases a mocked standard Gamepad button across real rAF ticks."""
    page.evaluate("(idx) => window.__MOCK_GAMEPAD__.setButton(idx, true)", button_index)
    page.wait_for_timeout(hold_ms)
    page.evaluate("(idx) => window.__MOCK_GAMEPAD__.setButton(idx, false)", button_index)
    page.wait_for_timeout(settle_ms)


def pulse_gamepad_axis(page: Any, axis_x: float, axis_y: float, hold_ms: int = 90, settle_ms: int = 75) -> None:
    """Pulses mocked Gamepad left stick axes across real rAF ticks."""
    page.evaluate(
        "([x, y]) => { window.__MOCK_GAMEPAD__.setAxis(0, x); window.__MOCK_GAMEPAD__.setAxis(1, y); }",
        [axis_x, axis_y],
    )
    page.wait_for_timeout(hold_ms)
    page.evaluate(
        "() => { window.__MOCK_GAMEPAD__.setAxis(0, 0); window.__MOCK_GAMEPAD__.setAxis(1, 0); }"
    )
    page.wait_for_timeout(settle_ms)


LAYOUT_AUDIT_JS = """
() => {
  const vw = window.innerWidth;
  const vh = window.innerHeight;

  function isVisible(el) {
    if (!el || el.hidden) return false;
    let cur = el;
    while (cur && cur !== document.body) {
      if (cur.hidden) return false;
      const st = window.getComputedStyle(cur);
      if (st.display === 'none' || st.visibility === 'hidden' || Number(st.opacity) === 0) return false;
      cur = cur.parentElement;
    }
    const r = el.getBoundingClientRect();
    return r.width > 0.5 && r.height > 0.5;
  }

  // Prefer auditing the active modal overlay if one is visible; else audit all visible interactive controls
  const overlays = Array.from(document.querySelectorAll('.overlay, [role="dialog"]')).filter(isVisible);
  const scope = overlays.length > 0 ? overlays[overlays.length - 1] : document.body;

  const selectors = 'button, input, select, textarea, a[href], [data-focus-item], [role="button"]';
  const els = Array.from(scope.querySelectorAll(selectors)).filter((el) => {
    if (!isVisible(el)) return false;
    if (el instanceof HTMLButtonElement && el.disabled) return false;
    return true;
  });

  const describe = (el) => {
    const id = el.id ? '#' + el.id : '';
    const fi = el.dataset && el.dataset.focusItem ? '[focus=' + el.dataset.focusItem + ']' : '';
    const hb = el.dataset && el.dataset.hudBox ? '[hud=' + el.dataset.hudBox + ']' : '';
    const txt = (el.textContent || '').trim().replace(/\\s+/g, ' ').slice(0, 32);
    return `${el.tagName.toLowerCase()}${id}${fi}${hb}("${txt}")`;
  };

  const boxes = els.map((el) => ({ el, desc: describe(el), r: el.getBoundingClientRect() }));
  const clipped = [];
  const overlaps = [];

  const tol = 3;
  for (const b of boxes) {
    if (b.r.left < -tol || b.r.top < -tol || b.r.right > vw + tol || b.r.bottom > vh + tol) {
      clipped.push({
        el: b.desc,
        rect: {
          left: Math.round(b.r.left),
          top: Math.round(b.r.top),
          right: Math.round(b.r.right),
          bottom: Math.round(b.r.bottom),
        },
        viewport: { vw, vh },
      });
    }
  }

  for (let i = 0; i < boxes.length; i += 1) {
    for (let j = i + 1; j < boxes.length; j += 1) {
      const a = boxes[i];
      const b = boxes[j];
      if (a.el.contains(b.el) || b.el.contains(a.el)) continue;
      const ix = Math.min(a.r.right, b.r.right) - Math.max(a.r.left, b.r.left);
      const iy = Math.min(a.r.bottom, b.r.bottom) - Math.max(a.r.top, b.r.top);
      if (ix > 2 && iy > 2) {
        overlaps.push({
          a: a.desc,
          b: b.desc,
          overlapPx: { w: Math.round(ix), h: Math.round(iy) },
        });
      }
    }
  }

  // Also audit visible non-interactive [data-hud-box] plaques across the entire viewport
  const hudEls = Array.from(document.querySelectorAll('[data-hud-box]')).filter(isVisible);
  const hudBoxes = hudEls.map((el) => ({ el, desc: describe(el), r: el.getBoundingClientRect() }));
  const hudClipped = [];
  const hudOverlaps = [];

  for (const b of hudBoxes) {
    if (b.r.left < -tol || b.r.top < -tol || b.r.right > vw + tol || b.r.bottom > vh + tol) {
      hudClipped.push({
        el: b.desc,
        rect: {
          left: Math.round(b.r.left),
          top: Math.round(b.r.top),
          right: Math.round(b.r.right),
          bottom: Math.round(b.r.bottom),
        },
        viewport: { vw, vh },
      });
    }
  }

  for (let i = 0; i < hudBoxes.length; i += 1) {
    for (let j = i + 1; j < hudBoxes.length; j += 1) {
      const a = hudBoxes[i];
      const b = hudBoxes[j];
      if (a.el.contains(b.el) || b.el.contains(a.el)) continue;
      const ix = Math.min(a.r.right, b.r.right) - Math.max(a.r.left, b.r.left);
      const iy = Math.min(a.r.bottom, b.r.bottom) - Math.max(a.r.top, b.r.top);
      if (ix > 2 && iy > 2) {
        hudOverlaps.push({
          a: a.desc,
          b: b.desc,
          overlapPx: { w: Math.round(ix), h: Math.round(iy) },
        });
      }
    }
  }

  return {
    scope: scope.id || scope.className || 'body',
    viewport: { vw, vh },
    checkedCount: boxes.length,
    clipped,
    overlaps,
    hudBoxCount: hudBoxes.length,
    hudClipped,
    hudOverlaps,
  };
}
"""


def audit_visible_layout(page: Any) -> dict[str, Any]:
    """Audits visible interactive controls and [data-hud-box] plaques for clipping and overlaps."""
    return page.evaluate(LAYOUT_AUDIT_JS)


def measure_raf_frame_times(page: Any, sample_count: int = 36) -> dict[str, float]:
    """Measures real requestAnimationFrame frame deltas on the live page."""
    deltas: list[float] = page.evaluate(
        """(n) => new Promise((resolve) => {
          const out = [];
          let last = performance.now();
          function step(now) {
            out.push(now - last);
            last = now;
            if (out.length >= n) resolve(out);
            else requestAnimationFrame(step);
          }
          requestAnimationFrame((t) => { last = t; requestAnimationFrame(step); });
        })""",
        sample_count,
    )
    if not deltas:
        return {"count": 0, "medianMs": 0.0, "p95Ms": 0.0, "p99Ms": 0.0, "maxMs": 0.0}
    ordered = sorted(float(d) for d in deltas)
    n = len(ordered)
    med = ordered[n // 2]
    p95 = ordered[min(n - 1, max(0, int(n * 0.95) - 1))]
    p99 = ordered[min(n - 1, max(0, int(n * 0.99) - 1))]
    return {
        "count": n,
        "medianMs": round(med, 2),
        "p95Ms": round(p95, 2),
        "p99Ms": round(p99, 2),
        "maxMs": round(ordered[-1], 2),
    }
