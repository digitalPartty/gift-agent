import asyncio
import os
import sys

os.environ["ADMIN_API_KEY"] = "test-admin-key"
os.environ["SSE_TOKEN_DELAY_SECONDS"] = "0"

if sys.platform == "win32":
    asyncio.set_event_loop_policy(asyncio.WindowsSelectorEventLoopPolicy())
