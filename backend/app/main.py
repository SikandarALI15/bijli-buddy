"""Bijli Buddy API. Interactive documentation is at /docs."""

import logging
from collections.abc import AsyncIterator
from contextlib import asynccontextmanager
from pathlib import Path

from fastapi import FastAPI, HTTPException, Request
from fastapi.exceptions import RequestValidationError
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import FileResponse, JSONResponse
from fastapi.staticfiles import StaticFiles
from sqlalchemy import text
from sqlalchemy.exc import SQLAlchemyError

from app.api.deps import Db
from app.api.routes import appliances, billing, profile, resilience, savings, solar, usage
from app.core.config import get_settings
from app.core.database import create_tables

logger = logging.getLogger("bijli_buddy")
settings = get_settings()


@asynccontextmanager
async def lifespan(_: FastAPI) -> AsyncIterator[None]:
    create_tables()
    yield


app = FastAPI(
    title=settings.app_name, version=settings.app_version, lifespan=lifespan,
    description="Energy estimates from the user's own data. Not an official bill calculator for any utility.",
)


@app.exception_handler(RequestValidationError)
async def validation_error(_: Request, error: RequestValidationError) -> JSONResponse:
    """Readable messages per field, without echoing the submitted values."""
    problems = [
        {"field": ".".join(str(part) for part in item["loc"][1:]), "message": item["msg"].removeprefix("Value error, ")}
        for item in error.errors()
    ]
    first = problems[0]
    detail = f"{first['field']}: {first['message']}" if first["field"] else first["message"]
    return JSONResponse({"detail": detail, "errors": problems}, status_code=422)


@app.middleware("http")
async def hide_internal_errors(request: Request, call_next):
    try:
        return await call_next(request)
    except Exception:
        logger.exception("Unhandled error on %s %s", request.method, request.url.path)
        return JSONResponse({"detail": "Something went wrong on our side. Please try again."}, status_code=500)


# Added last so it wraps everything, and error responses carry CORS headers too.
app.add_middleware(
    CORSMiddleware, allow_origins=settings.cors_origin_list, allow_methods=["GET", "POST", "PUT", "DELETE"],
    allow_headers=["Content-Type", "X-Workspace-Id"],
)


@app.get("/health", tags=["Health"])
def health(db: Db):
    try:
        db.execute(text("SELECT 1"))
    except SQLAlchemyError:
        logger.exception("Health check failed")
        raise HTTPException(503, "The database is not reachable.") from None
    return {"status": "ok", "version": settings.app_version, "database": db.get_bind().dialect.name}


for module in (profile, appliances, billing, usage, savings, resilience, solar):
    app.include_router(module.router)


def serve_frontend(dist: Path) -> None:
    """Serve the built React app, for the single-container deployment."""
    app.mount("/assets", StaticFiles(directory=dist / "assets"), name="assets")
    root = dist.resolve()

    @app.get("/{path:path}", include_in_schema=False)
    def frontend(path: str):
        if path == "api" or path.startswith("api/"):
            raise HTTPException(404, "Not found.")
        file = (root / path).resolve()
        if path and file.is_relative_to(root) and file.is_file():
            return FileResponse(file)
        return FileResponse(root / "index.html", headers={"Cache-Control": "no-cache"})


_dist = Path(settings.frontend_dist)
if (_dist / "index.html").is_file() and (_dist / "assets").is_dir():
    serve_frontend(_dist)
