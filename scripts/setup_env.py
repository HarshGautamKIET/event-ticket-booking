import secrets
from pathlib import Path

root = Path(__file__).resolve().parent.parent
target = root / ".env"
if target.exists():
    print(".env already exists; no changes made.")
else:
    content = (root / ".env.example").read_text(encoding="utf-8")
    content = content.replace(
        "replace-with-a-random-secret-of-at-least-32-characters", secrets.token_urlsafe(48)
    )
    target.write_text(content, encoding="utf-8")
    print("Created .env with a random JWT secret.")
