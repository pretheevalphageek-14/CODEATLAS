"""Structured logging setup for CODEATLAS backend."""

import logging
import sys


def setup_logging(debug: bool = False) -> None:
    """Configure root logger with consistent formatting."""
    level = logging.DEBUG if debug else logging.INFO
    logging.basicConfig(
        level=level,
        format="%(asctime)s | %(levelname)-8s | %(name)s | %(message)s",
        datefmt="%Y-%m-%dT%H:%M:%S",
        stream=sys.stdout,
        force=True,
    )
