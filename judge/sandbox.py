"""GNU/Python judge. Only IOI Isolate executes compiler inputs and contestant code."""
import contextlib
import math
import os
import shutil
import signal
import stat
import subprocess
import tempfile
import time
from pathlib import Path

from cses import OUTPUT_CHECKERS as CSES_OUTPUT_CHECKERS, native_slugs, native_source
from dong import ASKTREE, VLAN, AskTree, play, vlan_accepts
from mitm import OUTPUT_CHECKERS as MITM_OUTPUT_CHECKERS
from ndung import OUTPUT_CHECKERS as NDUNG_OUTPUT_CHECKERS, PARTIAL_CHECKERS as NDUNG_PARTIAL_CHECKERS
from test_input import decode_test_input
from thuan import PARTIAL_CHECKERS as THUAN_PARTIAL_CHECKERS

PARTIAL_CHECKERS = {**THUAN_PARTIAL_CHECKERS, **NDUNG_PARTIAL_CHECKERS}
OUTPUT_CHECKERS = {**CSES_OUTPUT_CHECKERS, **MITM_OUTPUT_CHECKERS, **NDUNG_OUTPUT_CHECKERS, VLAN: vlan_accepts}

SAFE_ENV = {"PATH": "/usr/bin:/bin", "LANG": "C", "LC_ALL": "C"}
CPP = {f"cpp{n}": f"-std=gnu++{n}" for n in (11, 14, 17, 20, 23)}
GXX = "/usr/bin/g++"
PYTHON = "/usr/bin/python3"
ARTIFACT_LIMIT = 24 * 1024 * 1024
CHECKER_RUNNER = '''
/box/checker /box/input /box/output /box/answer >&2
case "$?" in
  0) printf AC ;;
  1|2|4) printf WA ;;
  *) exit 3 ;;
esac
'''

class InfrastructureError(RuntimeError):
    pass

def tool_version(executable):
    return subprocess.check_output([executable, "--version"], env=SAFE_ENV, text=True,
                                   timeout=6).splitlines()[0][:160]

def outcome(meta, returncode, produced, cap):
    if returncode not in (0, 1) or meta.get("status") == "XX" or "time" not in meta or "cg-mem" not in meta:
        raise InfrastructureError("Isolate did not return usable cgroup measurements")
    if "cg-oom-killed" in meta:
        return "MLE"
    if produced > cap or meta.get("exitsig") == str(signal.SIGXFSZ.value):
        return "OLE"
    if meta.get("status") == "TO":
        return "TLE"
    if returncode or meta.get("status") or meta.get("exitcode", "0") != "0":
        return "RE"
    return "AC"

def bounded_binary(path):
    fd = os.open(path, os.O_RDONLY | os.O_NONBLOCK | os.O_NOFOLLOW)
    with os.fdopen(fd, "rb") as binary:
        info = os.fstat(fd)
        if not stat.S_ISREG(info.st_mode) or not 0 < info.st_size <= ARTIFACT_LIMIT:
            raise InfrastructureError("Invalid compiler artifact")
        return binary.read(ARTIFACT_LIMIT + 1)

class Sandbox:
    def __init__(self):
        self.isolate = shutil.which("isolate", path="/usr/local/bin:/usr/bin:/bin")
        if not self.isolate or not Path("/sys/fs/cgroup/cgroup.controllers").is_file():
            raise InfrastructureError("Cần IOI Isolate và cgroup v2. Worker chưa nhận bài.")
        if os.geteuid() == 0:
            raise InfrastructureError("Chạy worker bằng tài khoản Linux riêng, không chạy bằng root.")
        self.box_id = int(os.environ.get("JUDGE_BOX_ID", "0"))
        self.max_memory = int(os.environ.get("JUDGE_MAX_MEMORY_MB", "256"))
        if not 0 <= self.box_id <= 999 or not 64 <= self.max_memory <= 4096:
            raise InfrastructureError("Kiểm tra JUDGE_BOX_ID và JUDGE_MAX_MEMORY_MB")
        self.devices = Path("/var/lib/mambo-dev")
        if not self.devices.is_dir() or self.devices.stat().st_uid != 0 or self.devices.stat().st_mode & 0o022:
            raise InfrastructureError("Thiếu thư mục thiết bị tối thiểu /var/lib/mambo-dev do root quản lý")
        required = {"null":(1,3), "zero":(1,5), "random":(1,8), "urandom":(1,9)}
        if {p.name for p in self.devices.iterdir()} != set(required):
            raise InfrastructureError("Danh sách thiết bị sandbox không đúng cấu hình")
        for name, dev in required.items():
            s = (self.devices / name).lstat()
            if not stat.S_ISCHR(s.st_mode) or s.st_rdev != os.makedev(*dev):
                raise InfrastructureError("Thiết bị sandbox không hợp lệ")
        version = tool_version(GXX)
        self.languages = {code:version for code in CPP if code != "cpp23"}
        if os.environ.get("JUDGE_CPP23_QUALIFIED") == "1":
            self.languages["cpp23"] = version
        self.languages["py3"] = tool_version(PYTHON)
        self.cses_native_slugs = native_slugs() - OUTPUT_CHECKERS.keys()
        self.cses_checker_binaries = {}

    def manage(self, *args, **kwargs):
        return subprocess.run([self.isolate,"--cg",f"--box-id={self.box_id}",*args],
                              env=SAFE_ENV, close_fds=True, **kwargs)

    @contextlib.contextmanager
    def fresh(self):
        init = self.manage("--init", stdout=subprocess.PIPE, stderr=subprocess.PIPE, timeout=10)
        if init.returncode:
            raise InfrastructureError("Isolate --cg --init failed: " + init.stderr.decode(errors="replace")[:250])
        box = Path(os.fsdecode(init.stdout.strip())) / "box"
        try:
            fs = os.statvfs(box)
            if fs.f_blocks*fs.f_frsize > 256*1024**2 or not 1 <= fs.f_files <= 16384:
                raise InfrastructureError("Sandbox cần filesystem riêng giới hạn tối đa 256 MiB và 16384 inode; xem docs/WORKER.md")
            yield box
        finally:
            clean = self.manage("--cleanup", stdout=subprocess.DEVNULL, stderr=subprocess.PIPE, timeout=10)
            if clean.returncode:
                raise InfrastructureError("Isolate cleanup failed")

    def execute(self, argv, input_bytes, cpu, wall, ram, file_kb, output_cap, processes, deadline,
                tree=None, cancelled=lambda:False):
        if time.monotonic()+wall+2 > deadline:
            raise InfrastructureError("Hết ngân sách thời gian toàn lượt chấm")
        with tempfile.TemporaryDirectory(prefix="mambo-io-") as folder:
            host = Path(folder)
            meta_file = host/"metadata"
            args = ["--silent","--chdir=/box","--dir=/tmp=","--dir=/dev/shm=",
                    "--dir=/dev="+str(self.devices)+":dev:norec","--dir=/usr:norec",
                    "--env=PATH=/usr/bin:/bin","--env=LANG=C","--env=TMPDIR=/box",
                    f"--cg-mem={ram*1024}",f"--stack={ram*1024}",f"--time={cpu:.3f}",f"--wall-time={wall:.3f}",
                    f"--processes={processes}","--open-files=64","--core=0",f"--fsize={file_kb}",
                    "--meta="+str(meta_file),"--run","--",*argv]
            answer = None
            try:
                with (host/"err").open("wb") as err:
                    if tree is None:
                        (host/"stdin").write_bytes(input_bytes)
                        with (host/"stdin").open("rb") as inp, (host/"out").open("wb") as out:
                            proc = self.manage(*args, stdin=inp, stdout=out, stderr=err, timeout=wall+4)
                        produced = (host/"out").stat().st_size
                    else:
                        command = [self.isolate,"--cg",f"--box-id={self.box_id}",*args]
                        with subprocess.Popen(command, env=SAFE_ENV, close_fds=True,
                                              stdin=subprocess.PIPE, stdout=subprocess.PIPE, stderr=err,
                                              bufsize=0) as proc:
                            try:
                                produced, answer = play(proc, tree, output_cap, wall+4, cancelled)
                            except (subprocess.TimeoutExpired, InterruptedError):
                                proc.kill()
                                raise
            except (subprocess.TimeoutExpired, InterruptedError) as exc:
                raise InfrastructureError("Interactive lease lost" if isinstance(exc,InterruptedError)
                                          else "Sandbox supervisor timeout") from exc
            if not meta_file.is_file():
                raise InfrastructureError("Thiếu metadata của Isolate")
            meta = dict(line.split(":",1) for line in meta_file.read_text().splitlines() if ":" in line)
            v = outcome(meta,proc.returncode,produced+(host/"err").stat().st_size,output_cap)
            if v=="AC" and answer is False:
                v="WA"
            out = b""
            if tree is None:
                with (host/"out").open("rb") as output:
                    out = output.read(output_cap+1)
            with (host/"err").open("rb") as err:
                return v, math.ceil(float(meta["time"])*1000), int(meta["cg-mem"]), out, err.read(2000)

    def compile_cses_checker(self, slug, deadline):
        if slug in self.cses_checker_binaries:
            return self.cses_checker_binaries[slug]
        source, header = native_source(slug)
        with self.fresh() as box:
            for name, content in (("checker.cpp", source), ("testlib.h", header)):
                target = box / name
                target.write_bytes(content)
                target.chmod(0o644)
            argv = [GXX, "-std=gnu++17", "-O2", "-pipe", "-fdiagnostics-color=never",
                    "/box/checker.cpp", "-o", "/box/checker"]
            verdict, _, _, _, _ = self.execute(
                argv, b"", 20, 35, 512, ARTIFACT_LIMIT // 1024, 32768, 24, deadline)
            if verdict != "AC":
                raise InfrastructureError(f"CSES checker compilation failed ({slug})")
            artifact = bounded_binary(box / "checker")
        self.cses_checker_binaries[slug] = artifact
        return artifact

    def check_cses_output(self, slug, binary, data, expected, output, deadline):
        with self.fresh() as box:
            for name, content in (("checker", binary), ("input", data),
                                  ("output", output), ("answer", expected.encode())):
                target = box / name
                target.write_bytes(content)
                target.chmod(0o755 if name == "checker" else 0o644)
            verdict, _, _, result, _ = self.execute(
                ["/usr/bin/sh", "-c", CHECKER_RUNNER], b"", 4, 10, 256,
                32, 16384, 2, deadline)
        if verdict != "AC" or result not in (b"AC", b"WA"):
            raise InfrastructureError(f"CSES checker failed ({slug})")
        return result == b"AC"

    def judge(self, job, cancelled=lambda:False, report=lambda case:None):
        lang,src,limits=job["language"],job["source"].encode(),job["limits"]
        slug = job.get("slug", "")
        partial = PARTIAL_CHECKERS.get(slug)
        checker = OUTPUT_CHECKERS.get(slug)
        native_checker = slug in self.cses_native_slugs
        exam = slug.upper().startswith(("NCT2627I_", "NCT2627II_"))
        run_all = exam or partial is not None
        cpu = limits["time_ms"]/1000
        default_budget = 240
        if partial:
            # Partial scoring runs every test, including after a timeout.
            default_budget = max(default_budget, math.ceil(45 + len(job["cases"]) * (2 * cpu + 7)))
        budget = int(os.environ.get("JUDGE_BUDGET_SECONDS", str(default_budget)))
        if exam:
            # Reserve time for compilation, sandbox setup/cleanup and progress reports.
            exam_budget = math.ceil(70 + len(job["cases"]) * (2 * cpu + 30))
            budget = max(budget, exam_budget)
        if native_checker:
            budget = max(budget, math.ceil(90 + len(job["cases"]) * (2 * cpu + 24)))
        deadline = time.monotonic() + budget
        if lang not in self.languages or not 32<=limits["memory_mb"]<=self.max_memory:
            raise InfrastructureError("Worker incompatible with this job")
        is_cpp = lang in CPP
        interactive = slug==ASKTREE
        if interactive and not is_cpp:
            return dict(verdict="CE",score=0,time_ms=0,memory_kb=0,groups=[],
                        diagnostic="Bài này yêu cầu mã nguồn C++ với asktreelib.h.")
        filename = "main.cpp" if is_cpp else "main.py"
        if cancelled():
            raise InfrastructureError("Lease lost")
        with self.fresh() as box:
            source=box/filename
            source.write_bytes(src)
            source.chmod(0o644)
            if is_cpp:
                argv=[GXX,CPP[lang],"-O2","-pipe","-fdiagnostics-color=never","/box/main.cpp","-o","/box/main"]
                if interactive:
                    for name in ("asktreelib.h","asktree_driver.cpp"):
                        target=box/name
                        target.write_bytes(Path(__file__).with_name(name).read_bytes())
                        target.chmod(0o644)
                    argv.append("/box/asktree_driver.cpp")
            else:
                argv=[PYTHON,"-I","-B","-c","compile(open('/box/main.py','rb').read(), 'main.py', 'exec')"]
            v,_,_,_,err=self.execute(argv,b"",20,35,512,ARTIFACT_LIMIT//1024,32768,24,deadline)
            if v!="AC":
                return dict(verdict="CE",score=0,time_ms=0,memory_kb=0,groups=[],
                            diagnostic=err.decode("utf-8","replace")[:1600] or "Biên dịch vượt giới hạn hoặc thất bại.")
            artifact=bounded_binary(box/"main") if is_cpp else src
        checker_binary = self.compile_cses_checker(slug, deadline) if native_checker else None
        first_fail="AC"
        peak_ms=peak_kb=score=0
        groups=[]
        for group,weight in job["weights"].items():
            group_cases=[(n,c) for n,c in enumerate(job["cases"],1) if str(c["group_no"])==str(group)]
            if not group_cases:
                raise InfrastructureError("Test group is empty")
            passed=0
            fractions=[]
            group_verdict="AC"
            for number,case in group_cases:
                if cancelled():
                    raise InfrastructureError("Lease lost")
                with self.fresh() as box:
                    program=box/("main" if is_cpp else "main.py")
                    program.write_bytes(artifact)
                    program.chmod(0o755 if is_cpp else 0o644)
                    argv=["/box/main"] if is_cpp else [PYTHON,"-I","-B","/box/main.py"]
                    cap=limits["output_kb"]*1024
                    data=decode_test_input(case)
                    if interactive:
                        verdict,ms,kb,out,_=self.execute(argv,b"",cpu,2*cpu+2,
                            limits["memory_mb"],limits["output_kb"]+1,cap,1,deadline,
                            tree=AskTree(data),cancelled=cancelled)
                    else:
                        verdict,ms,kb,out,_=self.execute(argv,data,cpu,2*cpu+2,
                            limits["memory_mb"],limits["output_kb"]+1,cap,1,deadline)
                peak_ms=max(peak_ms,ms)
                peak_kb=max(peak_kb,kb)
                if verdict=="AC" and (partial or checker) and "input_encoding" in case:
                    case={**case,"input":data.decode()}
                if partial:
                    fraction=partial(case,out) if verdict=="AC" else 0
                    fractions.append(fraction)
                    if verdict=="AC" and fraction<1:
                        verdict="WA"
                elif verdict=="AC" and not interactive:
                    if checker_binary is not None:
                        valid = self.check_cses_output(slug, checker_binary, data, case["expected"], out, deadline)
                    else:
                        valid = (checker(case,out) if checker
                                 else out.split()==case["expected"].encode().split())
                    if not valid:
                        verdict="WA"
                report(dict(test_no=number,verdict=verdict,time_ms=ms,memory_kb=kb))
                if verdict!="AC":
                    if first_fail=="AC":
                        first_fail=verdict
                    if group_verdict=="AC":
                        group_verdict=verdict
                    if not run_all:
                        break
                else:
                    passed+=1
            if partial:
                earned=round(int(weight)*math.fsum(fractions)/len(group_cases),8)
            elif exam:
                earned=round(int(weight)*passed/len(group_cases),8)
            else:
                earned=int(weight) if group_verdict=="AC" else 0
            score+=earned
            groups.append(dict(group=int(group),passed=passed,total=len(group_cases),verdict=group_verdict,score=earned))
        score=100 if first_fail=="AC" else min(round(score,8),99.99999999)
        return dict(verdict=first_fail,score=score,time_ms=peak_ms,memory_kb=peak_kb,groups=groups)
