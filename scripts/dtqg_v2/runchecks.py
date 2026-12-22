from crosscheck import *
from audit_dtqg import packs


def check(folder):
    verified = set(
        "01D 01F 02D 03A 03D 03F 04D 05A 06B 08B 08C 08D 09A 09C 09D 09F 10A 10B 10C 10E 10F 11A 11B 11C 11D 11E 12A 12B 12D 13F 15A 15D 17A 17B 17D".split()
    )
    failed = 0
    examples = {p["info"]["slug"][-3:]: p["info"]["samples"] for p in packs(folder)}
    files = sorted(folder.glob("???.json"))
    if len(files) != 95 or {file.stem for file in files} != examples.keys():
        raise ValueError("Run the builder for all 17 packs first")
    for file in files:
        k = file.stem
        if k in verified or (sys.argv[2:] and not any(k.startswith(x) for x in sys.argv[2:])):
            continue
        checked = 0
        for idx, case in enumerate(json.loads(file.read_text())["new"]):
            try:
                z = alt(k, decode_test_input(case))
                if lines(z).split() != case["expected"].split():
                    raise ValueError("mismatch")
                checked += 1
            except Exception as ex:
                print(
                    "failed",
                    k,
                    idx,
                    type(ex).__name__,
                    ex.__traceback__.tb_next.tb_lineno if ex.__traceback__.tb_next else "-",
                    flush=True,
                )
                failed += 1
                break
        for j, sample in enumerate(examples[k]):
            if lines(alt(k, sample["input"].encode())).split() != sample["output"].split():
                print("sample mismatch", k, j, flush=True)
                failed += 1
        print(k, checked, flush=True)
    return failed


if __name__ == "__main__":
    sys.exit(bool(check(Path(sys.argv[1]))))
