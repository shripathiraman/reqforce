from __future__ import annotations

from fastapi import FastAPI, HTTPException, Request, status
from fastapi.exceptions import RequestValidationError
from fastapi.responses import JSONResponse


class AppException(Exception):
    """Base application exception matching NestJS JSON error shape."""

    def __init__(self, status_code: int, message: str, error: str = "Error") -> None:
        self.status_code = status_code
        self.message = message
        self.error = error
        super().__init__(message)


class NotFoundError(AppException):
    def __init__(self, message: str = "Resource not found") -> None:
        super().__init__(status.HTTP_404_NOT_FOUND, message, "Not Found")


class UnauthorizedError(AppException):
    def __init__(self, message: str = "Unauthorized") -> None:
        super().__init__(status.HTTP_401_UNAUTHORIZED, message, "Unauthorized")


class ForbiddenError(AppException):
    def __init__(self, message: str = "Forbidden") -> None:
        super().__init__(status.HTTP_403_FORBIDDEN, message, "Forbidden")


class BadRequestError(AppException):
    def __init__(self, message: str = "Bad request") -> None:
        super().__init__(status.HTTP_400_BAD_REQUEST, message, "Bad Request")


class ConflictError(AppException):
    def __init__(self, message: str = "Conflict") -> None:
        super().__init__(status.HTTP_409_CONFLICT, message, "Conflict")


def register_exception_handlers(app: FastAPI) -> None:
    """Register global exception handlers matching NestJS {statusCode, message, error}."""

    @app.exception_handler(AppException)
    async def app_exception_handler(_request: Request, exc: AppException) -> JSONResponse:
        return JSONResponse(
            status_code=exc.status_code,
            content={
                "statusCode": exc.status_code,
                "message": exc.message,
                "error": exc.error,
            },
        )

    @app.exception_handler(HTTPException)
    async def http_exception_handler(_request: Request, exc: HTTPException) -> JSONResponse:
        return JSONResponse(
            status_code=exc.status_code,
            content={
                "statusCode": exc.status_code,
                "message": exc.detail,
                "error": "HTTP Exception",
            },
        )

    @app.exception_handler(RequestValidationError)
    async def validation_exception_handler(
        _request: Request, exc: RequestValidationError
    ) -> JSONResponse:
        messages = [
            f"{'.'.join(str(loc) for loc in err['loc'])}: {err['msg']}"
            for err in exc.errors()
        ]
        return JSONResponse(
            status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
            content={
                "statusCode": status.HTTP_422_UNPROCESSABLE_ENTITY,
                "message": messages,
                "error": "Validation Error",
            },
        )
