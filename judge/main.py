#!/usr/bin/env python3
"""One outbound HTTPS worker. Secrets are loaded only on the host."""
import argparse
import contextlib
import fcntl
import json
import os
import random
import re
import ssl
import threading
import time
import urllib.error
import urllib.parse
import urllib.request
import uuid
from pathlib import Path

from sandbox import InfrastructureError, Sandbox
from smoke import verify
from test_input import GZIP_INPUT_CAPABILITY

class NoRedirect(urllib.request.HTTPRedirectHandler):
    def redirect_request(self, req, fp, code, msg, headers, newurl):
        return None

class API:
    def __init__(self):
        base=os.environ["SUPABASE_URL"].rstrip("/")
        parsed=urllib.parse.urlparse(base)
        if parsed.scheme!="https" or not parsed.hostname or parsed.username or parsed.password or parsed.path or parsed.query or parsed.fragment:
            raise InfrastructureError("SUPABASE_URL phải là origin HTTPS của project")
        self.base=base+"/rest/v1/rpc/mambo_"
        self.key=os.environ["JUDGE_WORKER_TOKEN"]
        public=os.environ["SUPABASE_PUBLISHABLE_KEY"]
        if not re.fullmatch(r"sb_publishable_[A-Za-z0-9_-]+",public) or len(self.key)<40:
            raise InfrastructureError("Cần publishable key và worker token riêng")
        self.headers={"apikey":public,"Content-Type":"application/json","Accept":"application/json"}
        self.http=urllib.request.build_opener(NoRedirect(), urllib.request.HTTPSHandler(context=ssl.create_default_context()))

    def call(self,operation,*,timeout=8,**params):
        data=json.dumps({"p_key":self.key,**params},separators=(",",":")).encode()
        req=urllib.request.Request(self.base+operation,data=data,headers=self.headers,method="POST")
        with self.http.open(req,timeout=timeout) as response:
            raw=response.read(8*1024*1024+1)
            if len(raw)>8*1024*1024:
                raise InfrastructureError("Payload too large")
            return json.loads(raw)

@contextlib.contextmanager
def heartbeat(api,job):
    stop=threading.Event()
    lost=threading.Event()
    last=time.monotonic()
    def keep():
        nonlocal last
        while not stop.wait(15):
            try:
                if not api.call("renew",p_id=job["id"],p_lease=job["lease"]):
                    lost.set()
                    return
                last=time.monotonic()
            except (OSError,ValueError):
                if time.monotonic()-last>56:
                    lost.set()
                    return
    thread=threading.Thread(target=keep,daemon=True)
    thread.start()
    try:
        yield lost
    finally:
        stop.set()
        thread.join(timeout=10)

def process(api,box,job):
    with heartbeat(api,job) as lost:
        cases=[]
        published=-1
        next_report=0.0

        def publish_progress():
            nonlocal published,next_report
            if lost.is_set() or published==len(cases) or time.monotonic()<next_report:
                return
            next_report=time.monotonic()+1
            try:
                if api.call("report_testcase_progress",timeout=2,p_id=job["id"],p_lease=job["lease"],p_cases=cases):
                    published=len(cases)
                else:
                    lost.set()
            except (OSError,ValueError) as exc:
                # Progress telemetry must not prevent the legacy finish RPC from saving a verdict.
                next_report=time.monotonic()+5
                if getattr(exc,"code",None)==404:
                    next_report=float("inf")

        def record_case(case):
            cases.append(case)
            publish_progress()

        publish_progress()
        try:
            result=box.judge(job,lost.is_set,record_case)
            result["cases"]=cases
        except (InfrastructureError,OSError,ValueError,TimeoutError,KeyError,RuntimeError) as exc:
            if not lost.is_set():
                api.call("retry",p_id=job["id"],p_lease=job["lease"])
            print("Judge infrastructure:",type(exc).__name__,str(exc)[:140],flush=True)
            return
        deadline=time.monotonic()+55
        while not lost.is_set() and time.monotonic()<deadline:
            try:
                committed=api.call("finish",p_id=job["id"],p_lease=job["lease"],p_result=result)
                print(job["id"],result["verdict"] if committed else "stale lease",flush=True)
                return
            except (OSError,ValueError):
                time.sleep(3)

def serve(api,box):
    capabilities={**box.languages,GZIP_INPUT_CAPABILITY:"1","_nct_ii_scoring_v1":"1"}
    nonce=str(uuid.uuid4())
    delay=2
    while True:
        try:
            job=api.call("claim",p_claim=nonce,p_caps=capabilities,p_memory=box.max_memory)
            nonce=str(uuid.uuid4())
            delay=2
            if job:
                process(api,box,job)
            else:
                time.sleep(12)
        except (OSError,ValueError,InfrastructureError) as exc:
            print("Queue unavailable:",type(exc).__name__,getattr(exc,"code",""),flush=True)
            time.sleep(delay+random.random())
            delay=min(delay*2,40)

def main():
    parser=argparse.ArgumentParser()
    parser.add_argument("command",choices=["doctor","run"])
    args=parser.parse_args()
    state=Path(os.environ.get("JUDGE_STATE",str(Path.home()/".local/state/mambo-judge")))
    state.mkdir(parents=True,exist_ok=True,mode=0o700)
    with (state/"worker.lock").open("a") as lock:
        try:
            fcntl.flock(lock,fcntl.LOCK_EX|fcntl.LOCK_NB)
        except BlockingIOError:
            raise SystemExit("Một worker đang chạy. Dừng nó trước khi chạy doctor.")
        box=Sandbox()
        # Fail closed: the worker must prove all named verdicts at every startup.
        verify(box)
        if args.command=="run":
            serve(API(),box)

if __name__=="__main__":
    import subprocess
    try:
        main()
    except (InfrastructureError,subprocess.SubprocessError,OSError,KeyError,ValueError) as exc:
        raise SystemExit(str(exc))
