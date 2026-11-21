"""Check the TDDL26 Dong problems with non-unique output or an interactive API."""
from contextlib import suppress
import os
import re
from selectors import DefaultSelector, EVENT_READ, EVENT_WRITE
import subprocess
import time

ASKTREE = "TDDL26_DONG_D9ASKTREEZ"
VLAN = "TDDL26_DONG_D8VLAN"
MAX_QUESTIONS = 12000
NATURAL = re.compile(rb"[0-9]{1,8}")

def natural(word):
    if not NATURAL.fullmatch(word):
        raise ValueError("Expected an unsigned integer")
    return int(word)

def vlan_accepts(case, out):
    n, m, *edges = map(int, case["input"].split())
    optimum = int(case["expected"].split()[0])
    words = out.split(None, n + 1)
    if len(words) != n + 1:
        return False
    try:
        k, *colors = map(natural, words)
    except ValueError:
        return False
    return k == optimum and all(1 <= c <= k for c in colors) and all(
        colors[edges[2*i]-1] != colors[edges[2*i+1]-1] for i in range(m)
    )

class AskTree:
    def __init__(self, data):
        n, *edges = map(int, data.split())
        if not 2 <= n <= 5000 or len(edges) != 2 * (n-1):
            raise ValueError("Invalid hidden tree")
        self.n = n
        self.remaining = set()
        adj = [[] for _ in range(n+1)]
        for u, v in zip(edges[::2], edges[1::2]):
            if not 1 <= u < v <= n:
                raise ValueError("Invalid hidden edge")
            self.remaining.add((u, v))
            adj[u].append(v)
            adj[v].append(u)
        if len(self.remaining) != n-1:
            raise ValueError("Duplicate hidden edge")

        self.depth = [-1] * (n+1)
        self.position = [0] * (n+1)
        self.depth[1] = 0
        parent = [1] * (n+1)
        stack = [1]
        seen = 0
        while stack:
            u = stack.pop()
            self.position[u] = seen
            seen += 1
            for v in adj[u]:
                if self.depth[v] < 0:
                    self.depth[v] = self.depth[u] + 1
                    parent[v] = u
                    stack.append(v)
        if seen != n:
            raise ValueError("Hidden tree is disconnected")
        self.parents = [parent]
        for _ in range(n.bit_length()):
            parent = [parent[parent[i]] for i in range(n+1)]
            self.parents.append(parent)
        self.count = 0

    def distance(self, u, v):
        depth = self.depth
        total = depth[u] + depth[v]
        if depth[u] < depth[v]:
            u, v = v, u
        diff = depth[u] - depth[v]
        while diff:
            step = diff & -diff
            u = self.parents[step.bit_length()-1][u]
            diff ^= step
        if u != v:
            for parent in reversed(self.parents):
                if parent[u] != parent[v]:
                    u, v = parent[u], parent[v]
            u = self.parents[0][u]
        return total - 2 * depth[u]

    def reply(self, line):
        fields = line.split()
        if not fields:
            return b""
        if not self.remaining:
            raise ValueError("The final edge has already been reported")
        op, *words = fields
        values = list(map(natural, words))
        if op == b"A" and len(values) == 2:
            edge = tuple(sorted(values))
            if edge not in self.remaining:
                raise ValueError("Incorrect or repeated edge")
            self.remaining.remove(edge)
            return b""
        if op != b"Q" or not values:
            raise ValueError("Invalid ASK or ANSWER")
        count, *nodes = values
        self.count += 1
        if (self.count > MAX_QUESTIONS or count != len(nodes) or not 2 <= count <= self.n
                or min(nodes) < 1 or max(nodes) > self.n or len(set(nodes)) != count):
            raise ValueError("Invalid ASK vertices or question limit exceeded")
        nodes.sort(key=self.position.__getitem__)
        prev = nodes[-1]
        length = 0
        for node in nodes:
            length += self.distance(prev, node)
            prev = node
        return f"{length//2}\n".encode()

def play(process, tree, cap, timeout, cancelled):
    """Pipe only public arguments and query replies across the sandbox boundary."""
    deadline = time.monotonic() + timeout
    size = 0
    invalid = False
    pending = bytearray(f"{tree.n}\n".encode())
    received = bytearray()
    reader, writer = process.stdout, process.stdin
    os.set_blocking(reader.fileno(), False)
    os.set_blocking(writer.fileno(), False)

    with DefaultSelector() as ready:
        ready.register(reader, EVENT_READ)
        ready.register(writer, EVENT_WRITE)
        listening = True

        def close_input():
            if not writer.closed:
                with suppress(KeyError):
                    ready.unregister(writer)
                writer.close()
            pending.clear()

        while listening:
            remaining = deadline - time.monotonic()
            if cancelled():
                raise InterruptedError("Lease lost")
            if remaining <= 0:
                raise subprocess.TimeoutExpired(process.args, timeout)
            for _, event in ready.select(min(remaining, 0.25)):
                if event == EVENT_WRITE:
                    if writer.closed:
                        continue
                    try:
                        del pending[:os.write(writer.fileno(), pending)]
                    except BlockingIOError:
                        continue
                    except BrokenPipeError:
                        close_input()
                        continue
                    if not pending:
                        ready.unregister(writer)
                    continue
                try:
                    chunk = os.read(reader.fileno(), 65536)
                except BlockingIOError:
                    continue
                if not chunk:
                    ready.unregister(reader)
                    listening = False
                    close_input()
                    break
                size = min(size + len(chunk), cap + 1)
                if invalid:
                    continue
                if size > cap:
                    invalid = True
                    close_input()
                    continue
                received.extend(chunk)
                lines = received.split(b"\n")
                received = lines.pop()
                try:
                    if len(received) > 32768:
                        raise ValueError("Message too long")
                    for line in lines:
                        answer = tree.reply(line)
                        if answer:
                            if writer.closed:
                                raise ValueError("Input closed before query reply")
                            if not pending:
                                ready.register(writer, EVENT_WRITE)
                            pending.extend(answer)
                except ValueError:
                    invalid = True
                    close_input()
        if received.strip():
            invalid = True
    process.wait(timeout=max(0.01, deadline-time.monotonic()))
    return size, not invalid and not tree.remaining
