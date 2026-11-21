const { execFileSync } = require('node:child_process');
const { createDecipheriv, createHash } = require('node:crypto');
const { writeFileSync } = require('node:fs');

const key = process.argv[2]?.trim();
if (!/^[a-f0-9]{64}$/i.test(key ?? '')) {
    console.error('Enter the 64-character key from your Codex chat.');
    process.exit(1);
}

try {
    const encrypted = execFileSync('git', ['show', 'FETCH_HEAD:TDDL26_Dong.zip.aes'],
        { maxBuffer: 16 * 1024 * 1024 });
    const decipher = createDecipheriv('aes-256-gcm', Buffer.from(key, 'hex'), encrypted.subarray(0, 12));
    decipher.setAuthTag(encrypted.subarray(12, 28));
    const zip = Buffer.concat([decipher.update(encrypted.subarray(28)), decipher.final()]);
    if (createHash('sha256').update(zip).digest('hex') !== '5e85c8df46729689d486319ed4654f0c4e2b4ff625812feb403fe89b7893bc1d') {
        throw new Error('ZIP checksum mismatch.');
    }
    const name = 'TDDL26_Dong-goi-de-va-test.zip';
    writeFileSync(name, zip, { flag: 'wx' });
    console.log('Saved ' + name);
} catch (error) {
    console.error(error.code === 'EEXIST' ? 'The ZIP already exists in this folder.' : error.message);
    process.exitCode = 1;
}
