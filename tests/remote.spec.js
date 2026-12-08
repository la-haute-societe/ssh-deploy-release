import { describe, it, beforeEach, afterEach } from 'node:test';
import assert from 'node:assert/strict';
import childProcess from 'node:child_process';
import { EventEmitter } from 'node:events';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import sinon from 'sinon';

import Options from '../src/Options.js';
import Remote from '../src/Remote.js';


/**
 * Logger stub
 */
function createLogger() {
    return {
        fatal:   sinon.stub(),
        error:   sinon.stub(),
        log:     sinon.stub(),
        debug:   sinon.stub(),
    };
}

/**
 * Remote with default options
 */
function createRemote(options, logger = createLogger(), onError = sinon.stub()) {
    return new Remote(new Options({
        host:       'example.com',
        username:   'deploy',
        deployPath: '/var/www/project',
        ...options,
    }).get(), logger, onError);
}

/**
 * Fake ssh2 exec stream
 */
function createStream() {
    const stream  = new EventEmitter();
    stream.stderr = new EventEmitter();
    return stream;
}


describe('Remote - synchronize', function () {
    let execStub;

    beforeEach(function () {
        execStub = sinon.stub(childProcess, 'exec');
    });

    afterEach(function () {
        execStub.restore();
    });

    /**
     * Run synchronize and return the local command and its environment
     */
    function synchronize(remote) {
        remote.synchronize('www', '/var/www/project/releases/tag', '/var/www/project/synchronized', () => {});
        assert.ok(execStub.calledOnce, 'child_process.exec() should be called');

        const [command, { env }] = execStub.firstCall.args;
        return { command, env };
    }


    it('should never put the password in the command line (#25)', function () {
        const password    = `p@ss'w"o)r(d$!#&;\`|<>`;
        const { command, env } = synchronize(createRemote({ mode: 'synchronize', password }));

        assert.ok(!command.includes(password), 'The password should not be in the command');
        assert.match(command, /--rsh=sshpass -e ssh -l deploy -p 22 -o StrictHostKeyChecking=no/);
        assert.strictEqual(env.SSHPASS, password);
    });

    it('should use the private key and pass its passphrase using the environment', function () {
        const workingDirectory = fs.mkdtempSync(path.join(os.tmpdir(), 'ssh-deploy-release-'));
        const privateKeyFile   = path.join(workingDirectory, 'my key');
        fs.writeFileSync(privateKeyFile, 'fake key');

        const { command, env } = synchronize(createRemote({
            mode:       'synchronize',
            privateKeyFile,
            passphrase: 'secret passphrase',
        }));

        assert.ok(!command.includes('secret passphrase'));
        assert.ok(command.includes(`sshpass -e -P "assphrase for key" ssh -l deploy -p 22 -o StrictHostKeyChecking=no -i "${privateKeyFile}"`));
        assert.strictEqual(env.SSHPASS, 'secret passphrase');

        fs.rmSync(workingDirectory, { recursive: true, force: true });
    });

    it('should not use sshpass without password nor passphrase (ex: ssh-agent)', function () {
        const { command, env } = synchronize(createRemote({ mode: 'synchronize', password: null }));

        assert.ok(!command.includes('sshpass'));
        assert.strictEqual(env.SSHPASS, process.env.SSHPASS);
    });

    it('should synchronize the local folder to the remote synchronized folder', function () {
        const { command } = synchronize(createRemote({ mode: 'synchronize', port: 2222 }));

        assert.match(command, /^rsync /);
        assert.match(command, / -p 2222 /);
        assert.match(command, / --delete-excluded -a --stats --delete www\/ 'deploy@example\.com:\/var\/www\/project\/synchronized'$/);
    });

    it('should escape excluded paths', function () {
        const { command } = synchronize(createRemote({ mode: 'synchronize', exclude: ['my folder', 'node_modules'] }));

        assert.ok(command.includes(`'--exclude=my folder' '--exclude=node_modules'`));
    });

    it('should add rsyncOptions given as a string as-is', function () {
        const { command } = synchronize(createRemote({ mode: 'synchronize', rsyncOptions: '--exclude-from="exclude.txt" --checksum' }));

        assert.ok(command.includes(' --exclude-from="exclude.txt" --checksum '));
    });

    it('should escape rsyncOptions given as an array', function () {
        const { command } = synchronize(createRemote({ mode: 'synchronize', rsyncOptions: ['--exclude-from=my excludes.txt', '--checksum'] }));

        assert.ok(command.includes(` '--exclude-from=my excludes.txt' --checksum `));
    });

    it('should handle the compression option', function () {
        assert.match(synchronize(createRemote({ compression: true })).command, / --compress /);
        execStub.resetHistory();
        assert.match(synchronize(createRemote({ compression: 3 })).command, / --compress --compress-level=3 /);
        execStub.resetHistory();
        assert.doesNotMatch(synchronize(createRemote({ compression: false })).command, /--compress/);
    });

    it('should copy the synchronized folder to the release folder', function () {
        const remote                = createRemote({ mode: 'synchronize' });
        const synchronizeRemoteStub = sinon.stub(remote, 'synchronizeRemote').yields();
        const done                  = sinon.stub();

        execStub.yields(null, 'stdout', '');
        remote.synchronize('www', '/var/www/project/releases/tag', '/var/www/project/synchronized', done);

        assert.ok(synchronizeRemoteStub.calledWith('/var/www/project/synchronized', '/var/www/project/releases/tag'));
        assert.ok(done.calledOnce);
    });

    it('should stop on rsync error', function () {
        const logger = createLogger();
        const remote = createRemote({ mode: 'synchronize' }, logger);
        const done   = sinon.stub();

        execStub.yields(new Error('rsync failed'), '', '');
        remote.synchronize('www', '/var/www/project/releases/tag', '/var/www/project/synchronized', done);

        assert.ok(logger.fatal.calledOnce);
        assert.ok(done.notCalled);
    });
});


describe('Remote - exec', function () {

    it('should give the command output to the callback', function (t, done) {
        const remote = createRemote();
        const stream = createStream();
        remote.connection = { exec: sinon.stub().yields(null, stream) };

        remote.exec('ls', (error, exitCode, exitSignal, stdout) => {
            assert.strictEqual(error, null);
            assert.strictEqual(exitCode, 0);
            assert.deepStrictEqual(stdout, ['file1\n', 'file2\n']);
            done();
        });

        stream.emit('data', Buffer.from('file1\n'));
        stream.emit('data', Buffer.from('file2\n'));
        stream.emit('close', 0);
    });

    it('should log the output when asked (#26)', function () {
        const logger = createLogger();
        const remote = createRemote({}, logger);
        const stream = createStream();
        const done   = sinon.stub();
        remote.connection = { exec: sinon.stub().yields(null, stream) };

        remote.exec('echo hello', done, true);
        stream.emit('data', Buffer.from('hello'));
        stream.emit('close', 0);

        assert.ok(logger.log.calledWith('STDOUT: hello'));
        assert.ok(logger.fatal.notCalled);
        assert.ok(done.calledOnce);
    });

    it('should stop when the command fails', function () {
        const logger = createLogger();
        const remote = createRemote({}, logger);
        const stream = createStream();
        remote.connection = { exec: sinon.stub().yields(null, stream) };

        remote.exec('false', () => {});
        stream.stderr.emit('data', Buffer.from('oops'));
        stream.emit('close', 1);

        assert.ok(logger.error.calledWith('STDERR: oops'));
        assert.ok(logger.fatal.calledOnce);
    });

    it('should call onError when the command cannot be executed', function () {
        const onError = sinon.stub();
        const remote  = createRemote({}, createLogger(), onError);
        const error   = new Error('Channel open failure');
        const done    = sinon.stub();
        remote.connection = { exec: sinon.stub().yields(error) };

        remote.exec('ls', done);

        assert.ok(onError.calledOnceWith('ls', error));
        assert.ok(done.notCalled);
    });
});


describe('Remote - execMultiple', function () {

    it('should execute commands in series', function (t, done) {
        const remote   = createRemote();
        const execStub = sinon.stub(remote, 'exec').yields(null, 0);

        remote.execMultiple(['first', 'second'], () => {
            assert.deepStrictEqual(execStub.args.map(args => args[0]), ['first', 'second']);
            done();
        });
    });
});


describe('Remote - createSymboliclink', function () {

    it('should create the link and its target', function (t, done) {
        const remote           = createRemote();
        const execMultipleStub = sinon.stub(remote, 'execMultiple').yields();

        remote.createSymboliclink('../../../shared/logs', '/var/www/project/releases/tag/app/logs', () => {
            assert.deepStrictEqual(execMultipleStub.firstCall.args[0], [
                'mkdir -p `dirname /var/www/project/releases/tag/app/logs`',
                'if test ! -e /var/www/project/shared/logs; then mkdir -p /var/www/project/shared/logs; fi',
                'ln -nfs ../../../shared/logs /var/www/project/releases/tag/app/logs',
            ]);
            done();
        });
    });
});


describe('Remote - getPenultimateRelease', function () {

    it('should resolve with the previous release', async function () {
        const remote = createRemote();
        sinon.stub(remote, 'exec').yields(null, 0, null, ['/var/www/project/releases/2026-01-01/\n']);

        assert.strictEqual(await remote.getPenultimateRelease(), '/var/www/project/releases/2026-01-01/\n');
    });

    it('should reject when there is no previous release', async function () {
        const remote = createRemote();
        sinon.stub(remote, 'exec').yields(null, 0, null, []);

        await assert.rejects(remote.getPenultimateRelease(), error => error === 'No previous release to rollback to');
    });
});
