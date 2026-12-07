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
    for language in box.languages:
        if language not in ("py3","cpp17"):
            if box.judge(fixture(SAMPLES["AC"],language))["verdict"]!="AC":
                raise InfrastructureError("Compiler mode failed: "+language)
    print("SELFTEST Python, filesystem, network namespace, compiler modes OK",flush=True)
