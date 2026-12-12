"""
Pytest fixtures for HTTP smoke tests and Playwright browser E2E tests.
"""

from collections.abc import Generator
import glob
import os
import socket
import threading
import time

from fastapi.testclient import TestClient
from playwright.sync_api import Browser, BrowserContext, Page, Playwright, sync_playwright
import pytest
import uvicorn

from app.main import app


def _find_free_port() -> int:
    with socket.socket(socket.AF_INET, socket.SOCK_STREAM) as sock:
        sock.bind(("127.0.0.1", 0))
        return int(sock.getsockname()[1])


def _resolve_chromium_executable() -> str | None:
    """Finds cached Chromium headless shell if Playwright's default binary is absent."""
    patterns = [
        os.path.expanduser(
            "~/.cache/ms-playwright/chromium_headless_shell-*/chrome-headless-shell-linux64/chrome-headless-shell"
        ),
        os.path.expanduser(
            "~/.cache/ms-playwright/chromium-*/chrome-linux64/chrome"
        ),
    ]
    for pattern in patterns:
        matches = sorted(glob.glob(pattern), reverse=True)
        for match in matches:
            if os.path.isfile(match) and os.access(match, os.X_OK):
                return match
    return None


@pytest.fixture()
def client() -> TestClient:
    """FastAPI HTTP smoke test client."""
    return TestClient(app)


@pytest.fixture(scope="session")
def live_server_url() -> Generator[str, None, None]:
    """Starts a live Uvicorn server on a free local port for browser E2E tests."""
    port = _find_free_port()
    config = uvicorn.Config(app, host="127.0.0.1", port=port, log_level="warning")
    server = uvicorn.Server(config)
    thread = threading.Thread(target=server.run, daemon=True)
    thread.start()

    deadline = time.monotonic() + 10.0
    while time.monotonic() < deadline:
        try:
            with socket.create_connection(("127.0.0.1", port), timeout=0.2):
                break
        except OSError:
            time.sleep(0.05)

    yield f"http://127.0.0.1:{port}"

    server.should_exit = True
    thread.join(timeout=5.0)


@pytest.fixture(scope="session")
def playwright_instance() -> Generator[Playwright, None, None]:
    with sync_playwright() as p:
        yield p


@pytest.fixture(scope="session")
def browser(playwright_instance: Playwright) -> Generator[Browser, None, None]:
    executable = _resolve_chromium_executable()
    launch_kwargs: dict[str, object] = {"headless": True}
    if executable:
        launch_kwargs["executable_path"] = executable
    browser_obj = playwright_instance.chromium.launch(**launch_kwargs)
    yield browser_obj
    browser_obj.close()


@pytest.fixture()
def context(browser: Browser) -> Generator[BrowserContext, None, None]:
    ctx = browser.new_context()
    yield ctx
    ctx.close()


@pytest.fixture()
def page(context: BrowserContext) -> Generator[Page, None, None]:
    pg = context.new_page()
    yield pg
    pg.close()
