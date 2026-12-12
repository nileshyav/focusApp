"""
Ticket 08 tests: contract cleanup verification (zero legacy DB, Alembic, auth/DB dependencies, or DB secrets).
"""

from pathlib import Path
import tomllib
from fastapi.testclient import TestClient
import pytest
import yaml


REPO_ROOT = Path(__file__).resolve().parent.parent


def test_legacy_server_db_and_alembic_artifacts_removed() -> None:
    removed_paths = [
        "alembic",
        "alembic.ini",
        "app/core",
        "app/todos",
        "app/pomodoro",
        "app/analytics",
        "app/users",
        "templates/partials",
        "templates/login.html",
        "templates/signup.html",
    ]
    for rel in removed_paths:
        assert not (REPO_ROOT / rel).exists(), f"Expected legacy artifact {rel} to be removed"


def test_pyproject_has_no_db_or_supabase_dependencies() -> None:
    pyproject = tomllib.loads((REPO_ROOT / "pyproject.toml").read_text(encoding="utf-8"))
    deps_blob = "\n".join(pyproject["project"]["dependencies"]).lower()
    for forbidden in ("supabase", "sqlalchemy", "alembic", "psycopg2", "pydantic-settings", "python-dotenv"):
        assert forbidden not in deps_blob


def test_k8s_and_infisical_drop_todoapp_secret_and_keep_registry_secret() -> None:
    deployment = yaml.safe_load((REPO_ROOT / "k8s" / "deployment.yaml").read_text(encoding="utf-8"))
    pod_spec = deployment["spec"]["template"]["spec"]
    container = pod_spec["containers"][0]

    assert "envFrom" not in container
    assert {"name": "dockerhub-registry-secret"} in pod_spec["imagePullSecrets"]
    assert container["livenessProbe"]["httpGet"]["path"] == "/health"
    assert container["readinessProbe"]["httpGet"]["path"] == "/health"

    infisical = yaml.safe_load(
        (REPO_ROOT / "k8s" / "infisical-secret.yaml").read_text(encoding="utf-8")
    )
    secret_names = [
        ref["secretName"] for ref in infisical["spec"]["managedKubeSecretReferences"]
    ]
    assert "todoapp-secret" not in secret_names
    assert "dockerhub-registry-secret" in secret_names


def test_app_boots_and_serves_routes_without_env_vars(
    monkeypatch: pytest.MonkeyPatch, client: TestClient
) -> None:
    for var in ("DATABASE_URL", "SUPABASE_URL", "SUPABASE_KEY"):
        monkeypatch.delenv(var, raising=False)

    assert client.get("/").status_code == 200
    assert client.get("/performance").status_code == 200
    assert client.get("/health").status_code == 200
    assert client.get("/todos").status_code == 404
    assert client.post("/add").status_code == 404
    assert client.post("/pomodoro/complete").status_code == 404
