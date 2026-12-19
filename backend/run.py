import argparse
import asyncio
import sys

import uvicorn


def main() -> None:
    parser = argparse.ArgumentParser(description="Run the Gift Agent API")
    parser.add_argument("--host", default="127.0.0.1")
    parser.add_argument("--port", type=int, default=8001)
    args = parser.parse_args()
    config = uvicorn.Config("app.main:app", host=args.host, port=args.port, loop="asyncio")
    server = uvicorn.Server(config)
    if sys.platform == "win32":
        # uvicorn 0.58 forces ProactorEventLoop on Windows; psycopg async needs a selector.
        asyncio.run(server.serve(), loop_factory=asyncio.SelectorEventLoop)
    else:
        server.run()


if __name__ == "__main__":
    main()
