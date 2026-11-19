"""Creates a private local worker env file and prints only its hash-registration SQL."""
import argparse
import hashlib
import os
import secrets
from pathlib import Path
from urllib.parse import urlparse

parser=argparse.ArgumentParser()
parser.add_argument("--url",required=True)
parser.add_argument("--publishable-key",required=True)
parser.add_argument("--out",default=".env")
a=parser.parse_args()
url=urlparse(a.url)
if url.scheme!="https" or not url.hostname or url.hostname!=url.netloc or url.path not in ("","/") or url.query or url.fragment:
    parser.error("Enter a Supabase HTTPS origin")
if not a.publishable_key.startswith("sb_publishable_") or not all(c.isalnum() or c in "_-" for c in a.publishable_key):
    parser.error("Use the public sb_publishable_ key")
token=secrets.token_urlsafe(48)
digest=hashlib.sha256(token.encode()).hexdigest()
fd=os.open(Path(a.out),os.O_CREAT|os.O_EXCL|os.O_WRONLY,0o600)
with os.fdopen(fd,"w") as f:
    f.write(f"SUPABASE_URL={a.url.rstrip('/')}\nSUPABASE_PUBLISHABLE_KEY={a.publishable_key}\nJUDGE_WORKER_TOKEN={token}\nJUDGE_MAX_MEMORY_MB=256\nJUDGE_CPP23_QUALIFIED=0\n")
print("insert into mambo_private.worker(singleton,key_hash) values(true,decode('"+digest+"','hex'))")
print("on conflict(singleton) do update set key_hash=excluded.key_hash,seen_at=null,languages='{}';")
