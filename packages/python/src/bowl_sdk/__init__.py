"""Bowl SDK — experimental Linux local automation."""

from .browser import Browser, Page, Element, Scan, Locator
from .client import Operation
from .errors import (
    BowlError,
    BowlConnectionError,
    ProtocolError,
    AuthenticationError,
    PermissionDeniedError,
    SessionExpiredError,
    SessionRevokedError,
    StaleElementError,
    ElementNotFoundError,
    ElementNotInteractableError,
    OperationBusyError,
    OperationCancelledError,
    OperationTimeoutError,
    RateLimitError,
    InvalidResponseError,
    UnsupportedMethodError,
)

from .batches import plan_batches, stream_batches

__version__ = "0.1.0a2"
__all__ = [
    "Browser",
    "plan_batches",
    "stream_batches",
    "Page",
    "Locator",
    "Element",
    "Scan",
    "Operation",
    "BowlError",
    "BowlConnectionError",
    "ProtocolError",
    "AuthenticationError",
    "PermissionDeniedError",
    "SessionExpiredError",
    "SessionRevokedError",
    "StaleElementError",
    "ElementNotFoundError",
    "ElementNotInteractableError",
    "OperationBusyError",
    "OperationCancelledError",
    "OperationTimeoutError",
    "RateLimitError",
    "InvalidResponseError",
    "UnsupportedMethodError",
    "__version__",
]
