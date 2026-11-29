import logging
import sys
import types

# Ensure Windows Application Control does not trip on unused _hist_gradient_boosting DLLs
hgb = types.ModuleType("sklearn.ensemble._hist_gradient_boosting.gradient_boosting")
hgb.HistGradientBoostingClassifier = None
hgb.HistGradientBoostingRegressor = None
sys.modules.setdefault("sklearn.ensemble._hist_gradient_boosting", types.ModuleType("sklearn.ensemble._hist_gradient_boosting"))
sys.modules.setdefault("sklearn.ensemble._hist_gradient_boosting.gradient_boosting", hgb)

from fastapi import FastAPI, Request
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse

from app.api.routes.analytics import router as analytics_router
from app.api.routes.customers import router as customers_router
from app.api.routes.health import router as health_router
from app.api.routes.model import router as model_router
from app.api.routes.predict import router as predict_router
from app.core.config import get_settings
from app.core.logging import configure_logging
from app.ml.predictor import ChurnPredictor
from app.services.customer_repo import CustomerRepository

settings = get_settings()
configure_logging(settings.log_level)
logger = logging.getLogger("churniq.api")


def create_app() -> FastAPI:
    """Build and configure the FastAPI application instance."""
    application = FastAPI(
        title=settings.app_name,
        version=settings.app_version,
        description="ChurnIQ — Telecom Customer Churn Intelligence API",
        docs_url="/docs",
        redoc_url="/redoc",
    )

    application.add_middleware(
        CORSMiddleware,
        allow_origins=settings.cors_origin_list,
        allow_credentials=True,
        allow_methods=["*"],
        allow_headers=["*"],
    )

    @application.exception_handler(Exception)
    async def unhandled_exception_handler(request: Request, exc: Exception) -> JSONResponse:
        logger.exception("Unhandled error on %s %s: %s", request.method, request.url.path, str(exc))
        return JSONResponse(
            status_code=500,
            content={"detail": "An unexpected internal server error occurred."},
        )

    # Preload singletons at startup
    @application.on_event("startup")
    async def startup_event():
        logger.info("Initializing ChurnPredictor & CustomerRepository...")
        ChurnPredictor.get()
        CustomerRepository.get()

    # Mount API routers
    application.include_router(health_router)
    application.include_router(predict_router)
    application.include_router(customers_router)
    application.include_router(analytics_router)
    application.include_router(model_router)

    return application


app = create_app()
