import { describe, it, before } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync, spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { Client } from 'ssh2';

import Deployer from '../../src/ssh-deploy-release.js';


const host       = process.env.DEPLOY_HOST;
const password   = process.env.DEPLOY_PASSWORD;
const username   = 'deploy';
const localPath  = path.join(import.meta.dirname, 'folder-to-deploy');
const keyFolder  = fs.mkdtempSync(path.join(os.tmpdir(), 'ssh-deploy-release-e2e-'));
const keyFile    = path.join(keyFolder, 'id_ed25519');
const passphrase = 'my secret passphrase';

let tagIndex = 0;


/**
 * Execute a command on the server and return its output
 */
function ssh(command) {
    return new Promise((resolve, reject) => {
        const connection = new Client();
        connection.on('error', reject);
        connection.on('ready', () => {
            connection.exec(command, (error, stream) => {
                if (error) {
                    reject(error);
                    return;
                }

                let output = '';
                stream.on('data', data => output += data);
                stream.stderr.on('data', data => output += data);
                stream.on('close', code => {
                    connection.end();
                    code === 0 ? resolve(output.trim()) : reject(new Error(`"${command}" failed (${code}): ${output}`));
                });
            });
        });
        connection.connect({ host, username, password });
    });
}

/**
 * Run a deployer method and return a promise
 */
function run(method, options) {
    return new Promise((resolve, reject) => {
        const deployer = new Deployer({
            host,
            username,
            password,
            localPath,
            tag: `release-${String(++tagIndex).padStart(2, '0')}`,
            archiveName: path.join(keyFolder, 'release.tar.gz'),
            ...options,
        });

        deployer[method](error => error ? reject(error) : resolve(deployer));
    });
}


describe('End-to-end', { skip: !host && 'DEPLOY_HOST is not defined, run `npm run test:e2e`' }, function () {

    before(async function () {
        execFileSync('ssh-keygen', ['-t', 'ed25519', '-N', passphrase, '-f', keyFile, '-q']);
        const publicKey = fs.readFileSync(keyFile + '.pub', 'utf8').trim();

        await ssh(`mkdir -p ~/.ssh && chmod 700 ~/.ssh && echo '${publicKey}' > ~/.ssh/authorized_keys && chmod 600 ~/.ssh/authorized_keys`);
    });


    describe('archive mode', function () {
        const deployPath = '/home/deploy/archive';

        it('should deploy a tar archive using a password with special characters', async function () {
            const deployer = await run('deployRelease', {
                deployPath,
                exclude:        ['exclude-this/**'],
                share:          { 'logs': 'app/logs', 'uploads': { symlink: 'uploads', mode: '777' } },
                create:         ['cache'],
                makeWritable:   ['cache'],
                makeExecutable: ['index.html'],
                // A command writing on stdout must not break the deployment (#26)
                onAfterDeploy:  ['echo "Deployed" && ls -la'],
            });

            assert.strictEqual(await ssh(`readlink ${deployPath}/www`), `releases/${deployer.release.tag}`);
            assert.strictEqual(await ssh(`cat ${deployPath}/www/index.html`), 'test');
            assert.strictEqual(await ssh(`test -e ${deployPath}/www/exclude-this && echo yes || echo no`), 'no');
            assert.strictEqual(await ssh(`test -d ${deployPath}/www/app/logs && echo yes`), 'yes');
            assert.strictEqual(await ssh(`test -d ${deployPath}/shared/logs && echo yes`), 'yes');
            assert.strictEqual(await ssh(`test -d ${deployPath}/www/cache && test -w ${deployPath}/www/cache && echo yes`), 'yes');
            assert.strictEqual(await ssh(`test -x ${deployPath}/www/index.html && echo yes`), 'yes');
            assert.strictEqual(await ssh(`test -e ${deployPath}/www/release.tar.gz && echo yes || echo no`), 'no');
            assert.ok(!fs.existsSync(path.join(keyFolder, 'release.tar.gz')), 'The local archive should be deleted');
        });

        it('should deploy a zip archive using a private key with a passphrase', async function () {
            const deployer = await run('deployRelease', {
                deployPath,
                password:    '',
                privateKeyFile: keyFile,
                passphrase,
                archiveType: 'zip',
                archiveName: path.join(keyFolder, 'release.zip'),
            });

            assert.strictEqual(await ssh(`readlink ${deployPath}/www`), `releases/${deployer.release.tag}`);
            assert.strictEqual(await ssh(`test -f ${deployPath}/www/exclude-this/01.txt && echo yes`), 'yes');
        });

        it('should keep only the last releases', async function () {
            await run('deployRelease', { deployPath, releasesToKeep: 2 });

            assert.strictEqual(await ssh(`ls ${deployPath}/releases | wc -l`), '2');
        });

        it('should rollback to the previous release', async function () {
            const previousRelease = await ssh(`ls -r ${deployPath}/releases | awk 'NR==2'`);

            await run('rollbackToPreviousRelease', { deployPath });

            assert.match(await ssh(`readlink ${deployPath}/www`), new RegExp(`_rollback-to_${previousRelease}$`));
            assert.strictEqual(await ssh(`cat ${deployPath}/www/index.html`), 'test');
        });

        it('should remove the releases when allowed', async function () {
            await run('removeRelease', { deployPath, allowRemove: true });

            assert.strictEqual(await ssh(`test -e ${deployPath} && echo yes || echo no`), 'no');
        });
    });


    describe('synchronize mode', function () {
        const deployPath = '/home/deploy/synchronize';

        it('should deploy using a password with special characters (#25)', async function () {
            const deployer = await run('deployRelease', {
                deployPath,
                mode:    'synchronize',
                exclude: ['exclude-this'],
            });

            assert.strictEqual(await ssh(`readlink ${deployPath}/www`), `releases/${deployer.release.tag}`);
            assert.strictEqual(await ssh(`cat ${deployPath}/www/index.html`), 'test');
            assert.strictEqual(await ssh(`test -e ${deployPath}/www/exclude-this && echo yes || echo no`), 'no');
            assert.strictEqual(await ssh(`ls -A /home/deploy | grep -c sshpass || true`), '0');
        });

        it('should deploy using a private key with a passphrase', async function () {
            const deployer = await run('deployRelease', {
                deployPath,
                mode:           'synchronize',
                password:       '',
                privateKeyFile: keyFile,
                passphrase,
            });

            assert.strictEqual(await ssh(`readlink ${deployPath}/www`), `releases/${deployer.release.tag}`);
            assert.strictEqual(await ssh(`test -f ${deployPath}/www/exclude-this/01.txt && echo yes`), 'yes');
        });
    });


    describe('errors', function () {

        it('should exit with an error code when a remote command fails', function () {
            const script = `
                import Deployer from ${JSON.stringify(path.resolve(import.meta.dirname, '../../src/ssh-deploy-release.js'))};
                new Deployer({
                    host: ${JSON.stringify(host)},
                    username: 'deploy',
                    password: process.env.DEPLOY_PASSWORD,
                    localPath: ${JSON.stringify(localPath)},
                    deployPath: '/home/deploy/failure',
                    archiveName: ${JSON.stringify(path.join(keyFolder, 'failure.tar.gz'))},
                    onBeforeLink: 'exit 3',
                }).deployRelease();
            `;

            const result = spawnSync(process.execPath, ['--input-type=module', '-e', script], { encoding: 'utf8' });

            assert.strictEqual(result.status, 1, result.stdout + result.stderr);
            assert.match(result.stdout, /This command returns an error : "exit 3"/);
        });

        it('should exit with an error code when the authentication fails', function () {
            const script = `
                import Deployer from ${JSON.stringify(path.resolve(import.meta.dirname, '../../src/ssh-deploy-release.js'))};
                new Deployer({
                    host: ${JSON.stringify(host)},
                    username: 'deploy',
                    password: 'wrong password',
                    localPath: ${JSON.stringify(localPath)},
                    deployPath: '/home/deploy/failure',
                    archiveName: ${JSON.stringify(path.join(keyFolder, 'failure.tar.gz'))},
                }).deployRelease();
            `;

            const result = spawnSync(process.execPath, ['--input-type=module', '-e', script], { encoding: 'utf8' });

            assert.strictEqual(result.status, 1, result.stdout + result.stderr);
            assert.match(result.stdout, /Fatal error : Error: All configured authentication methods failed/);
        });
    });
});
