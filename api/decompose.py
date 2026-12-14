"""Vercel Python serverless: только разбор HTTP. Логика — в api/_lib/decompose_core.py."""

from __future__ import annotations

import json
import sys
from http.server import BaseHTTPRequestHandler
from pathlib import Path

_ROOT = Path(__file__).resolve().parents[1]
if str(_ROOT) not in sys.path:
    sys.path.insert(0, str(_ROOT))

from api._lib.decompose_core import BODY_LIMIT, log_failure, process, safe_fallback


class handler(BaseHTTPRequestHandler):
    def do_POST(self) -> None:
        self._respond()

    def do_OPTIONS(self) -> None:
        self._respond()

    def do_GET(self) -> None:
        self._respond()

    def do_PUT(self) -> None:
        self._respond()

    def do_DELETE(self) -> None:
        self._respond()

    def do_PATCH(self) -> None:
        self._respond()

    def do_HEAD(self) -> None:
        self._respond()

    def log_message(self, format: str, *args: object) -> None:
        return

    def _respond(self) -> None:
        try:
            remote = self.client_address[0] if self.client_address else None
            status, payload = process(self.command, self._read_body(), self.headers, remote_ip=remote)
        except Exception as exc:
            log_failure(exc)
            try:
                status, payload = 200, safe_fallback("")
            except Exception as inner:
                log_failure(inner)
                status, payload = 200, {"source": "fallback", "error": "Сценарий недоступен"}
        self._write(status, payload)

    def _read_body(self) -> bytes:
        if self.command != "POST":
            return b""
        raw_length = self.headers.get("Content-Length", "")
        try:
            length = int(raw_length)
        except (TypeError, ValueError):
            return b""
        if length <= 0:
            return b""
        return self.rfile.read(min(length, BODY_LIMIT + 1))

    def _write(self, status: int, payload: dict) -> None:
        data = b"" if status == 204 else json.dumps(payload, ensure_ascii=False).encode("utf-8")
        self.send_response(status)
        self.send_header("Content-Type", "application/json; charset=utf-8")
        self.send_header("Content-Length", str(len(data)))
        self.end_headers()
        if self.command != "HEAD" and data:
            self.wfile.write(data)
