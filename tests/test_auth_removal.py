"""
Ticket 02 tests: auth routes/UI removal and Kubernetes probe updates.
"""

from pathlib import Path
from fastapi.testclient import TestClient
from playwright.sync_api import Page
import yaml


def test_removed_auth_routes_return_404(client: TestClient) -> None:
    assert client.get("/login").status_code == 404
    assert client.post("/login", data={"email": "a@b.com", "password": "secret"}).status_code == 404
    assert client.get("/signup").status_code == 404
    assert client.post("/signup", data={"email": "a@b.com", "password": "secret"}).status_code == 404
    assert client.post("/dev-login").status_code == 404
    assert client.post("/logout").status_code == 404


def test_workspace_loads_directly_without_auth_controls(page: Page, live_server_url: str) -> None:
    page.goto(f"{live_server_url}/", wait_until="domcontentloaded")

    assert page.locator("header a[href='/login']").count() == 0
    assert page.locator("header a[href='/signup']").count() == 0
    assert page.locator("header form[action='/logout']").count() == 0
    assert "Focus & Task Workspace" in page.locator("h1").inner_text()


def test_k8s_probes_point_to_health() -> None:
    deployment_path = Path(__file__).resolve().parent.parent / "k8s" / "deployment.yaml"
    manifest = yaml.safe_load(deployment_path.read_text(encoding="utf-8"))
    container = manifest["spec"]["template"]["spec"]["containers"][0]
    assert container["livenessProbe"]["httpGet"]["path"] == "/health"
    assert container["readinessProbe"]["httpGet"]["path"] == "/health"
