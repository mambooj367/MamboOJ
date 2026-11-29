"""Trusted, ordinary contest fixtures, exclusively through Sandbox.judge."""
from base64 import b64encode
from gzip import compress

from sandbox import InfrastructureError

SAMPLES = {
    "AC": "#include <iostream>\nint main(){long long a,b;std::cin>>a>>b;std::cout<<a+b;}",
    "WA": "#include <iostream>\nint main(){std::cout<<0;}",
    "TLE": "int main(){volatile unsigned n=0;for(;;){n=n+1;}}",
    "MLE": "int main(){unsigned long n=128ul*1024*1024;volatile char* a=new char[n];for(unsigned long i=0;i<n;i+=4096)a[i]=1;return a[n-4096];}",
    "RE": "int main(){return 7;}",
    "CE": "int main( {",
    "OLE": "#include <cstdio>\nint main(){for(int i=0;i<200000;i++)std::putchar('x');}",
}

def fixture(source,language="cpp17"):
    return {"language":language,"source":source,"cases":[{"input":"9 7\n","expected":"16\n","group_no":1}],
            "limits":{"time_ms":350,"memory_mb":64,"output_kb":16},"weights":{"1":100}}

def verify_sum_of_four_values(box):
    solvable = {"input": b64encode(compress(b"6 10\n1 2 3 4 3 4\n")).decode("ascii"),
                "input_encoding": "gzip-base64", "expected": "1 2 3 4\n", "group_no": 1}
    unsolvable = {"input": "3 6\n1 2 3\n", "expected": "IMPOSSIBLE\n", "group_no": 1}
    checks = (
        ("print('6 3 2 1' if input().startswith('6 ') else 'IMPOSSIBLE')", [solvable, unsolvable], "AC"),
        ("print('IMPOSSIBLE')", [solvable], "WA"),
        ("print('1 3 3 3')", [solvable], "WA"),
    )
    for source, cases, expected in checks:
        job = fixture(source, "py3")
        job.update(slug="CSES1642", cases=cases)
        verdict = box.judge(job)["verdict"]
        if verdict != expected:
            raise InfrastructureError(f"Self-test CSES1642: expected {expected}, got {verdict}")
    print("SELFTEST CSES1642 alternative answers, distinct indices and IMPOSSIBLE OK", flush=True)

def verify_cses_checker(box):
    for output, expected in (("2 4 1 3 5", "AC"), ("1 2 3 4 5", "WA")):
        job = fixture(f"print({output!r})", "py3")
        job.update(slug="CSES1070", cases=[{"input": "5\n", "expected": "4 2 5 3 1\n", "group_no": 1}])
        verdict = box.judge(job)["verdict"]
        if verdict != expected:
            raise InfrastructureError(f"Self-test CSES1070: expected {expected}, got {verdict}")
    print("SELFTEST CSES1070 isolated output checker OK", flush=True)

def verify(box,full=True):
    for expected,src in SAMPLES.items():
        if full or expected=="AC":
            result=box.judge(fixture(src))
            if result["verdict"]!=expected:
                raise InfrastructureError(f"Self-test {expected}: got {result['verdict']}")
            print("SELFTEST",expected,flush=True)
    # Check only the sandbox's own visible interfaces, standard streams and paths.
    probe = ("import os\nfrom pathlib import Path\n"
             "assert os.getuid()!=0 and os.getenv('JUDGE_WORKER_TOKEN') is None\n"
             "assert not any(Path(p).exists() for p in ['/mnt/c','/home','/etc/shadow','/var/lib/mambo-judge'])\n"
             "ifs=Path('/proc/net/dev').read_text().splitlines()[2:]\n"
             "assert all(x.split(':')[0].strip()=='lo' for x in ifs)\n"
             "print(sum(map(int,input().split())))\n")
    if box.judge(fixture(probe,"py3"))["verdict"]!="AC":
        raise InfrastructureError("Python / kiểm tra cô lập thất bại")
    verify_sum_of_four_values(box)
    verify_cses_checker(box)
    for language in box.languages:
        if language not in ("py3","cpp17"):
            if box.judge(fixture(SAMPLES["AC"],language))["verdict"]!="AC":
                raise InfrastructureError("Compiler mode failed: "+language)
    print("SELFTEST Python, filesystem, network namespace, compiler modes OK",flush=True)
