'use strict';

const { createHmac, randomBytes, timingSafeEqual } = require('node:crypto');
const { createServer } = require('node:http');
const { execFile, spawn, spawnSync } = require('node:child_process');
const fs = require('node:fs');
const path = require('node:path');

const ORIGIN = 'https://mambooj.pages.dev';
const SUPABASE = 'https://exybmhfdfgjasfxprxdw.supabase.co';
const OWNER = 'mambo367';
const ADDRESS = '127.0.0.1';
const PORT = 38947;
const SERVICE = 'MamboOJJudgeLauncher';
const UNIT = 'mambo-judge.service';
const START = '/usr/local/lib/mambo-oj/start-judge';
const DRIFT = 30_000;
const KEY = /^[a-f0-9]{64}$/;
const DISTRO = /^[A-Za-z0-9][A-Za-z0-9_.-]{0,79}$/;

function sign(key, ...fields) {
  return createHmac('sha256', Buffer.from(key, 'hex'))
    .update(['mambo-judge-launcher-v1', ...fields].join('\n')).digest('hex');
}

async function verifyOwner(authorization, apikey) {
  if (!/^Bearer [\w-]+\.[\w-]+\.[\w-]+$/.test(authorization || '') ||
      (authorization || '').length > 8192 || !/^sb_publishable_[\w-]{1,120}$/.test(apikey || '')) return false;
  const options = {headers: {authorization, apikey}, redirect: 'error', signal: AbortSignal.timeout(7000)};
  const auth = await fetch(SUPABASE + '/auth/v1/user', options);
  if (!auth.ok) return false;
  const user = await auth.json();
  if (!/^[0-9a-f-]{36}$/i.test(user.id ?? '')) return false;
  const profiles = new URL(SUPABASE + '/rest/v1/mambo_profiles');
  profiles.searchParams.set('select', 'is_admin,enabled,username');
  profiles.searchParams.set('id', 'eq.' + user.id);
  const response = await fetch(profiles, options);
  if (!response.ok) return false;
  const [profile] = await response.json();
  return profile?.enabled === true && profile?.is_admin === true &&
    profile.username?.toLowerCase() === OWNER;
}

function makeServer({loadKey, startWorker, stopWorker, workerStatus, observeWorker = () => {},
    confirmAction, authorize = verifyOwner, origin = ORIGIN, port = PORT}) {
  const used = new Map();
  let lastAction = 0;
  let confirming = false;

  const server = createServer({maxHeaderSize: 12 * 1024, headersTimeout: 8000}, async (req, res) => {
    const headers = req.headers;
    const action = req.url === '/start' ? 'start' : req.url === '/stop' ? 'stop' : null;
    if (headers.host !== ADDRESS + ':' + port || headers.origin !== origin ||
        (req.url !== '/status' && !action)) {
      res.writeHead(403).end();
      return;
    }

    const cors = {
      'Access-Control-Allow-Origin': origin,
      'Cache-Control': 'no-store',
      'Vary': 'Origin',
      'X-Content-Type-Options': 'nosniff',
    };
    if (req.method === 'OPTIONS' && headers['access-control-request-method'] === 'POST') {
      res.writeHead(204, {
        ...cors,
        'Access-Control-Allow-Methods': 'POST',
        'Access-Control-Allow-Headers': 'X-Mambo-Time, X-Mambo-Nonce, X-Mambo-Proof, Authorization, Apikey',
        'Access-Control-Allow-Private-Network': 'true',
        'Access-Control-Max-Age': '600',
      }).end();
      return;
    }
    if (req.method !== 'POST' || headers['transfer-encoding'] ||
        (headers['content-length'] && headers['content-length'] !== '0')) {
      res.writeHead(405, cors).end();
      return;
    }

    const timestamp = headers['x-mambo-time'] || '';
    const nonce = headers['x-mambo-nonce'] || '';
    const proof = headers['x-mambo-proof'] || '';
    const now = Date.now();
    if (!/^[0-9]{13}$/.test(timestamp) || Math.abs(now - Number(timestamp)) > DRIFT ||
        !/^[a-f0-9]{32}$/.test(nonce) || !KEY.test(proof)) {
      res.writeHead(403, cors).end();
      return;
    }
    const key = loadKey();
    if (!KEY.test(key || '') ||
        !timingSafeEqual(Buffer.from(proof, 'hex'), Buffer.from(sign(key, 'request', req.url, timestamp, nonce), 'hex'))) {
      res.writeHead(403, cors).end();
      return;
    }
    for (const [value, expires] of used) {
      if (expires < now) used.delete(value);
    }
    if (used.has(nonce) || used.size >= 500) {
      res.writeHead(429, cors).end();
      return;
    }
    used.set(nonce, Number(timestamp) + DRIFT);

    function reply(code, state) {
      const body = JSON.stringify({state});
      res.writeHead(code, {
        ...cors,
        'Content-Type': 'application/json; charset=utf-8',
        'Access-Control-Expose-Headers': 'X-Mambo-Proof',
        'X-Mambo-Proof': sign(key, 'response', nonce, String(code), body),
      }).end(body);
    }

    if (!action) {
      observeWorker();
      reply(200, workerStatus());
      return;
    }
    if (confirming || now - lastAction < 5000 || ['starting', 'stopping'].includes(workerStatus())) {
      reply(429, 'rate-limit');
      return;
    }
    confirming = true;
    lastAction = now;
    try {
      if (!await authorize(headers.authorization, headers.apikey) || key !== loadKey()) {
        reply(403, 'forbidden');
        return;
      }
      if (res.destroyed) return;
      if (!await confirmAction(action)) {
        reply(200, 'declined');
        return;
      }
      if (res.destroyed) return;
      if (key !== loadKey()) {
        reply(403, 'forbidden');
        return;
      }
      if (action === 'start') startWorker();
      else await stopWorker();
      reply(202, workerStatus());
    } catch {
      reply(503, 'failed');
    } finally {
      confirming = false;
    }
  });
  server.maxConnections = 32;
  server.requestTimeout = 10_000;
  return server;
}

function execute(executable, args, timeout) {
  return new Promise((resolve, reject) => {
    execFile(executable, args, {windowsHide: true, timeout, encoding: 'buffer', maxBuffer: 16 * 1024},
      (error, stdout) => error ? reject(error) : resolve(stdout));
  });
}

async function confirmOnWindows(action, powershell) {
  const isStart = action === 'start';
  const title = isStart ? 'MamboOJ - Bat trinh cham' : 'MamboOJ - Tat trinh cham';
  const question = isStart
    ? 'Cho phep MamboOJ bat Judge Worker trong WSL?'
    : 'Cho phep MamboOJ tat Judge Worker trong WSL? Bai dang cham co the phai cho cham lai.';
  const script = `$dialog = New-Object -ComObject WScript.Shell
$result = $dialog.Popup('${question}', 30, '${title}', 4404)
[Console]::WriteLine($result)
`;
  const output = await execute(powershell, ['-NoProfile', '-NonInteractive', '-STA', '-WindowStyle', 'Hidden', '-Command', script], 38000);
  return output.toString().trim() === '6';
}

function makeWorker(distro, wsl) {
  let active = null;
  let state = 'idle';
  let observing = false;
  let lastObservation = 0;
  let revision = 0;
  const workerArgs = ['-d', distro, '-u', 'root', '--exec'];

  async function distroRunning() {
    const buffer = await execute(wsl, ['--list', '--running', '--quiet'], 4000);
    const names = buffer.toString(buffer.includes(0) ? 'utf16le' : 'utf8');
    return names.split(/\r?\n/).some(name => name.trim().toLowerCase() === distro.toLowerCase());
  }

  return {
    workerStatus: () => state,
    observeWorker() {
      if (active || observing || state === 'stopping' || Date.now()-lastObservation < 5000) return;
      observing = true;
      lastObservation = Date.now();
      const attempt = revision;
      void (async () => {
        if (!await distroRunning()) return false;
        try {
          await execute(wsl, [...workerArgs, '/usr/bin/systemctl', 'is-active', '--quiet', UNIT], 4000);
          return true;
        } catch { return false; }
      })().then(running => {
        if (attempt === revision && (running || state !== 'failed')) state = running ? 'running' : 'idle';
      }).catch(() => {}).finally(() => { observing = false; });
    },
    startWorker() {
      if (active || state === 'stopping') return;
      revision++;
      state = 'starting';
      const child = spawn(wsl, [...workerArgs, START], {
        windowsHide: true, stdio: ['ignore', 'pipe', 'ignore'],
      });
      active = child;
      const startupTimeout = setTimeout(() => {
        if (active !== child || state !== 'starting') return;
        active = null;
        state = 'failed';
        child.kill();
      }, 90000);
      startupTimeout.unref();
      let tail = '';
      child.stdout.on('data', chunk => {
        if (active !== child || state !== 'starting') return;
        const text = tail + chunk.toString().replaceAll('\0', '');
        if (text.includes('MAMBO_JUDGE_STARTED')) {
          clearTimeout(startupTimeout);
          state = 'running';
        }
        tail = text.slice(-32);
      });
      child.once('error', () => {
        clearTimeout(startupTimeout);
        if (active !== child) return;
        active = null;
        state = 'failed';
      });
      child.once('close', code => {
        clearTimeout(startupTimeout);
        if (active !== child) return;
        active = null;
        if (state !== 'stopping') state = code === 0 && state === 'running' ? 'idle' : 'failed';
      });
    },
    async stopWorker() {
      revision++;
      const previous = state;
      state = 'stopping';
      try {
        if (await distroRunning()) await execute(wsl, [...workerArgs, '/usr/bin/systemctl', 'stop', UNIT], 50000);
        const keeper = active;
        active = null;
        keeper?.kill();
        state = 'idle';
      } catch (error) {
        state = previous;
        throw error;
      }
    },
  };
}

function checked(executable, args, options = {}) {
  const output = spawnSync(executable, args, {windowsHide: true, timeout: 120_000, ...options});
  if (output.error) throw output.error;
  if (output.status !== 0) throw new Error(path.basename(executable) + ' exited with code ' + output.status + '.');
  return output;
}

function installWsl(distro, wsl) {
  // Only the local setup command can install these fixed files as WSL root.
  const unit = path.resolve(__dirname, '../judge/mambo-judge.service');
  const stage = (source, target, mode) => {
    const data = fs.readFileSync(source, 'utf8').replaceAll('\r\n', '\n');
    return `printf %s '${Buffer.from(data).toString('base64')}' | /usr/bin/base64 -d > "$staging/data"
install -o root -g root -m ${mode} "$staging/data" ${target}`;
  };
  const installer = `set -eu
export PATH=/usr/local/sbin:/usr/local/bin:/usr/sbin:/usr/bin:/sbin:/bin
if [ ! -r /opt/mambo-oj/judge/main.py ]; then
  printf '%s\n' 'Install Judge Worker in /opt/mambo-oj/judge as described in docs/WORKER.md first.' >&2
  exit 1
fi
if ! command -v isolate >/dev/null || [ ! -f /sys/fs/cgroup/cgroup.controllers ]; then
  printf '%s\n' 'Install IOI Isolate and enable systemd/cgroup v2 in the judge distro first.' >&2
  exit 1
fi
if [ ! -f /etc/mambo-judge.env ]; then
  if [ ! -r /var/lib/mambo-judge/worker.env ]; then
    printf '%s\n' 'Configure the existing worker credentials first.' >&2
    exit 1
  fi
  install -o root -g root -m 0600 /var/lib/mambo-judge/worker.env /etc/mambo-judge.env
fi
staging=$(mktemp -d)
trap 'rm -f "$staging/data"; rmdir "$staging"' EXIT
install -d -o root -g root -m 0755 /usr/local/lib/mambo-oj
${stage(path.join(__dirname, 'prepare-isolate.sh'), '/usr/local/lib/mambo-oj/prepare-isolate', '0755')}
${stage(path.join(__dirname, 'start-judge-wsl.sh'), START, '0755')}
if ! /usr/bin/systemctl cat mambo-judge.service >/dev/null 2>&1; then
  ${stage(unit, '/etc/systemd/system/mambo-judge.service', '0644')}
fi
/usr/bin/systemctl daemon-reload
`;
  checked(wsl, ['-d', distro, '-u', 'root', '--exec', '/bin/sh', '-s'], {input: installer, stdio: ['pipe', 'inherit', 'inherit']});
}

function updateWslWorker(distro, wsl) {
  if (!DISTRO.test(distro || '')) throw new Error('Invalid WSL distro name.');
  const directory = path.resolve(__dirname, '../judge');
  const files = ['main.py', 'sandbox.py', 'smoke.py', 'test_input.py', 'dong.py', 'mitm.py', 'ndung.py',
    'thuan.py', 'asktreelib.h', 'asktree_driver.cpp', 'cses.py', 'cses-checkers.zip'];
  const stageFiles = files.map(name => {
    const file = path.join(directory, name);
    const source = name.endsWith('.zip')
      ? fs.readFileSync(file)
      : fs.readFileSync(file, 'utf8').replaceAll('\r\n', '\n');
    return `printf %s '${Buffer.from(source).toString('base64')}' | /usr/bin/base64 -d > "$staging/${name}"`;
  }).join('\n');
  const updater = `set -eu
export PATH=/usr/local/sbin:/usr/local/bin:/usr/sbin:/usr/bin:/sbin:/bin
if ! /usr/bin/systemctl cat ${UNIT} >/dev/null; then
  printf '%s\\n' 'Install the Judge Launcher before updating the worker.' >&2
  exit 1
fi
staging=$(mktemp -d)
trap 'rm -rf "$staging"' EXIT
${stageFiles}
/usr/bin/python3 -m compileall -q "$staging"
install -d -m 0755 /opt/mambo-oj/judge
cd "$staging"
install -o root -g root -m 0644 ${files.join(' ')} /opt/mambo-oj/judge/
/usr/bin/systemctl try-restart ${UNIT}
`;
  checked(wsl, ['-d', distro, '-u', 'root', '--exec', '/bin/sh', '-s'], {input: updater, stdio: ['pipe', 'inherit', 'inherit']});
}

function main() {
  if (process.platform !== 'win32' || !process.env.LOCALAPPDATA || !process.env.SystemRoot) {
    throw new Error('Run this launcher from Node.js on Windows.');
  }
  const directory = path.join(process.env.LOCALAPPDATA, 'MamboOJ', 'JudgeLauncher');
  const configFile = path.join(directory, 'device.json');
  const installed = path.join(directory, 'judge-launcher.cjs');
  function readConfig() {
    return JSON.parse(fs.readFileSync(configFile, 'utf8'));
  }
  function writeConfig(config) {
    const temporary = configFile + '.new';
    fs.writeFileSync(temporary, JSON.stringify(config), {mode: 0o600});
    fs.renameSync(temporary, configFile);
  }
  const wsl = path.join(process.env.SystemRoot, 'System32', 'wsl.exe');
  const reg = path.join(process.env.SystemRoot, 'System32', 'reg.exe');
  const powershell = path.join(process.env.SystemRoot, 'System32', 'WindowsPowerShell', 'v1.0', 'powershell.exe');
  const runKey = 'HKCU\\Software\\Microsoft\\Windows\\CurrentVersion\\Run';
  const action = process.argv[2];

  if (action === 'install') {
    const distro = process.argv[3] || 'Ubuntu-24.04';
    if (!DISTRO.test(distro)) throw new Error('Invalid WSL distro name.');
    fs.mkdirSync(directory, {recursive: true});
    const existing = fs.existsSync(configFile) ? readConfig() : {};
    const key = KEY.test(existing.key || '') ? existing.key : randomBytes(32).toString('hex');
    if (existing.distro && existing.distro !== distro) throw new Error('The launcher is already configured for ' + existing.distro + '.');
    installWsl(distro, wsl);
    writeConfig({key, distro});
    fs.copyFileSync(__filename, installed);
    checked(reg, ['add', runKey, '/v', SERVICE, '/t', 'REG_SZ', '/d', `"${process.execPath}" "${installed}" boot`, '/f']);
    spawn(process.execPath, [installed, 'serve'], {detached: true, windowsHide: true, stdio: 'ignore'}).unref();
    console.log('Pair at ' + ORIGIN + '/#/judge-launcher');
    console.log('Device key (keep private)\n' + key);
    console.log('The local launcher also starts when you sign in to Windows.');
  } else if (action === 'update-worker') {
    updateWslWorker(readConfig().distro, wsl);
    console.log('Judge Worker updated. The service was restarted if it was running.');
  } else if (action === 'boot') {
    spawn(process.execPath, [installed, 'serve'], {detached: true, windowsHide: true, stdio: 'ignore'}).unref();
  } else if (action === 'pair-code' || action === 'rotate-key') {
    const config = readConfig();
    if (!KEY.test(config.key || '')) throw new Error('Invalid launcher configuration.');
    if (action === 'rotate-key') {
      config.key = randomBytes(32).toString('hex');
      writeConfig(config);
    }
    console.log(config.key);
  } else if (action === 'serve') {
    const {key, distro} = readConfig();
    if (!KEY.test(key || '') || !DISTRO.test(distro || '')) {
      throw new Error('Invalid launcher configuration.');
    }
    const loadKey = () => {
      try {
        const config = readConfig();
        return config.distro === distro ? config.key : null;
      } catch { return null; }
    };
    makeServer({loadKey, ...makeWorker(distro, wsl),
      confirmAction:action => confirmOnWindows(action, powershell)}).listen(PORT, ADDRESS);
  } else {
    throw new Error('Usage: node scripts/judge-launcher.cjs install [WSL-distro] or update-worker or pair-code or rotate-key');
  }
}

if (require.main === module) {
  try {
    main();
  } catch (error) {
    console.error(error.message);
    process.exitCode = 1;
  }
}
module.exports = {makeServer, makeWorker, sign};
