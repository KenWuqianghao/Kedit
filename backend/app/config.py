from __future__ import annotations

import os

from dotenv import load_dotenv

load_dotenv()

FAL_KEY: str = os.getenv("FAL_KEY", "")
