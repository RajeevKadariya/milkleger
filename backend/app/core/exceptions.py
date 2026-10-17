"""Domain exceptions mapped to HTTP responses in ``app.main``."""


class DomainError(Exception):
    """Base class for expected business-rule violations."""

    status_code = 400
    code = "domain_error"

    def __init__(self, message: str, *, details: dict | None = None) -> None:
        super().__init__(message)
        self.message = message
        self.details = details or {}


class NotFoundError(DomainError):
    status_code = 404
    code = "not_found"


class ConflictError(DomainError):
    status_code = 409
    code = "conflict"


class InsufficientStockError(ConflictError):
    code = "insufficient_stock"


class ValidationError(DomainError):
    status_code = 422
    code = "validation_error"


class PermissionError_(DomainError):
    status_code = 403
    code = "forbidden"


class AuthError(DomainError):
    status_code = 401
    code = "unauthorized"


class AlreadyReversedError(ConflictError):
    code = "already_reversed"
