import os
from pathlib import Path

from dotenv import load_dotenv

# Load variables from .env.local in the project root (one level up from app/)
load_dotenv(Path(__file__).parent.parent / ".env.local")

api_key = os.getenv("GEMINI_API_KEY")


def main():
    if api_key:
        print("GEMINI_API_KEY loaded.")
    else:
        print("GEMINI_API_KEY not set. Add it to .env.local in the project root")


if __name__ == "__main__":
    main()
