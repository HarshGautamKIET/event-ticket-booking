"""FastAPI application entry point: assembles routers, CORS and the health check."""

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from app.config import get_settings
from app.routers import auth, bookings, events


def create_app() -> FastAPI:
    """Build and configure the API application."""
    app = FastAPI(title="Event Ticket Booking", version="0.1.0")
    app.include_router(auth.router)
    app.include_router(events.router)
    app.include_router(bookings.router)
    app.add_middleware(
        CORSMiddleware,
        allow_origins=get_settings().cors_origins,
        # Auth uses a bearer header, not cookies, so credentialed CORS is not needed.
        allow_credentials=False,
        allow_methods=["GET", "POST", "PUT", "DELETE"],
        allow_headers=["Authorization", "Content-Type"],
    )

    @app.get("/api/health")
    def health() -> dict[str, str]:
        """Liveness probe; does not touch the database."""
        return {"status": "ok"}

    return app


app = create_app()
