"""
FastAPI Application Module.
Serves the browser-local Workspace shell, Performance Report page, static assets,
and Kubernetes health probe without server-side authentication or database storage.
"""

import os
from fastapi import FastAPI, Request
from fastapi.responses import HTMLResponse
from fastapi.staticfiles import StaticFiles
from fastapi.templating import Jinja2Templates

BASE_DIR = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
STATIC_DIR = os.path.join(BASE_DIR, "static")
TEMPLATES_DIR = os.path.join(BASE_DIR, "templates")

app = FastAPI(title="Focus & Task Workspace")
app.mount("/static", StaticFiles(directory=STATIC_DIR), name="static")
templates = Jinja2Templates(directory=TEMPLATES_DIR)


@app.get("/health", tags=["Health"])
def health_check() -> dict[str, str]:
    """Database-free liveness and readiness probe endpoint."""
    return {"status": "ok"}


@app.get("/", response_class=HTMLResponse, tags=["Workspace"])
def workspace_page(request: Request) -> HTMLResponse:
    """Serves the main Workspace shell; Tasks and Focus Sessions live in browser IndexedDB."""
    return templates.TemplateResponse(request=request, name="index.html", context={})


@app.get("/performance", response_class=HTMLResponse, tags=["Analytics"])
def performance_report_page(request: Request) -> HTMLResponse:
    """Serves the Performance Report shell; analytics compute client-side from IndexedDB."""
    return templates.TemplateResponse(request=request, name="performance.html", context={})
