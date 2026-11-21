const { execFileSync } = require('node:child_process');
const { createDecipheriv, createHash } = require('node:crypto');
const { writeFileSync } = require('node:fs');

const key = process.argv[2]?.trim();
if (!/^[a-f0-9]{64}$/i.test(key ?? '')) {
    console.error('Enter the 64-character key from your Codex chat.');
    process.exit(1);
}

try {
    const encrypted = execFileSync('git', ['show', 'FETCH_HEAD:TDDL_Thuan.zip.aes'],
        { maxBuffer: 16 * 1024 * 1024 });
    const decipher = createDecipheriv('aes-256-gcm', Buffer.from(key, 'hex'), encrypted.subarray(0, 12));
    decipher.setAuthTag(encrypted.subarray(12, 28));
    const zip = Buffer.concat([decipher.update(encrypted.subarray(28)), decipher.final()]);
    if (createHash('sha256').update(zip).digest('hex') !== '3e3c7a9fd09fac7ada021fc4e10e60b3e5d0c63959877e5dbc094b122395e5d4') {
        throw new Error('ZIP checksum mismatch.');
    }
    const name = 'TDDL_Thuan-goi-de-va-test.zip';
    writeFileSync(name, zip, { flag: 'wx' });
    console.log('Saved ' + name);
} catch (error) {
    console.error(error.code === 'EEXIST' ? 'The ZIP already exists in this folder.' : error.message);
    process.exitCode = 1;
}
