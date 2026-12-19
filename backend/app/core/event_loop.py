import asyncio
import sys


def configure_event_loop() -> None:
    """psycopg async requires SelectorEventLoop on Windows."""
    if sys.platform == "win32":
        asyncio.set_event_loop_policy(asyncio.WindowsSelectorEventLoopPolicy())
