import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import sinon from 'sinon';

import Deployer from '../src/ssh-deploy-release.js';
import Options from '../src/Options.js';
import Release from '../src/Release.js';


describe('API', function () {

    it('should have deployRelease method', function () {
        let deployer = new Deployer({});
        assert.ok('deployRelease' in deployer);
    });

    it('should have removeRelease method', function () {
        let deployer = new Deployer({});
        assert.ok('removeRelease' in deployer);
    });

    it('should have rollbackToPreviousRelease method', function () {
        let deployer = new Deployer({});
        assert.ok('rollbackToPreviousRelease' in deployer);
    });
});

describe('Options', function () {

    it('should set default options', function () {
        let deployer       = new Deployer({});
        let defaultOptions = Options.defaultOptions();
        assert.deepStrictEqual(deployer.options, defaultOptions);
    });

    it('should override default options', function () {
        let deployer = new Deployer({
            debug: true
        });
        assert.strictEqual(deployer.options.debug, true);
    });
});

describe('Release', function () {

    it('should instance release object', function () {
        let deployer = new Deployer({});
        assert.ok('release' in deployer);
        assert.ok(deployer.release instanceof Release);
    });

    it('should have a tag (string)', function () {
        let deployer = new Deployer({
            tag: 'test'
        });
        assert.strictEqual(deployer.release.tag, 'test');
    });

    it('should have a tag (function)', function () {
        let deployer = new Deployer({
            tag: () => {
                return 'test'
            }
        });
        assert.strictEqual(deployer.release.tag, 'test');
    });

    it('should have a tag even if not defined', function () {
        let deployer = new Deployer({
            tag: ''
        });
        assert.notStrictEqual(deployer.release.tag, '');
    });

    it('should have a path', function () {
        let deployer = new Deployer({
            deployPath: 'deployPath',
            releaseFolder: 'releaseFolder',
            tag: 'tag'
        });
        assert.strictEqual(deployer.release.path, 'deployPath/releases/tag');
    });
});

describe('Deploy - Tasks', function () {

    it('should call all required tasks', function (t, done) {
        const requiredTasks = [
            'onBeforeDeployTask',
            'onBeforeDeployExecuteTask',
            'compressReleaseTask',
            'onBeforeConnectTask',
            'connectToRemoteTask',
            'createReleaseFolderOnRemoteTask',
            'uploadArchiveTask',
            'uploadReleaseTask',
            'decompressArchiveOnRemoteTask',
            'onBeforeLinkTask',
            'onBeforeLinkExecuteTask',
            'updateSharedSymbolicLinkOnRemoteTask',
            'createFolderTask',
            'makeDirectoriesWritableTask',
            'makeFilesExecutableTask',
            'updateCurrentSymbolicLinkOnRemoteTask',
            'onAfterDeployTask',
            'onAfterDeployExecuteTask',
            'remoteCleanupTask',
            'deleteLocalArchiveTask',
            'closeConnectionTask',
        ];

        let deployer = new Deployer();

        const stubs = requiredTasks.map(taskName => {
            let stub = sinon.stub(deployer, taskName).yieldsAsync();
            return {
                stub: stub,
                name: taskName
            };
        });

        deployer.deployRelease(() => {
            stubs.forEach(stub => {
                assert.ok(stub.stub.called, stub.name + ' method not called');
                stub.stub.restore();
            });
            done();
        });
    });

});

describe('Remove release - Tasks', function () {

    it('should call all required tasks', function (t, done) {
        const requiredTasks = [
            'onBeforeConnectTask',
            'connectToRemoteTask',
            'removeReleaseTask',
            'closeConnectionTask',
        ];

        let deployer = new Deployer({ allowRemove: true });

        const stubs = requiredTasks.map(taskName => {
            let stub = sinon.stub(deployer, taskName).yieldsAsync();
            return {
                stub: stub,
                name: taskName
            };
        });

        deployer.removeRelease(() => {
            stubs.forEach(stub => {
                assert.ok(stub.stub.called, stub.name + ' method not called');
                stub.stub.restore();
            });
            done();
        });
    });

});

describe('Remove release - Tasks', function () {

    it('should fail if removing is not allowed', function (t, done) {
        const forbiddenTasks = [
            'onBeforeConnectTask',
            'connectToRemoteTask',
            'removeReleaseTask',
            'closeConnectionTask',
        ];

        let deployer = new Deployer();

        const stubs = forbiddenTasks.map(taskName => {
            let stub = sinon.stub(deployer, taskName).yieldsAsync();
            return {
                stub: stub,
                name: taskName
            };
        });

        const consoleWarnSpy = sinon.spy(console, 'warn');

        deployer.removeRelease(() => {
            stubs.forEach(stub => {
                assert.ok(!stub.stub.called, stub.name + ' method called');
                stub.stub.restore();
            });

            const message = 'Removing is not allowed on this environment. Aborting…';
            assert.ok(consoleWarnSpy.calledWith(message), `console.warn('${message}') not called`);
            consoleWarnSpy.restore();
            done();
        });
    });

});

describe('RollbackToPreviousRelease - Tasks', function () {

    it('should call all required tasks', function (t, done) {
        const requiredTasks = [
            'onBeforeConnectTask',
            'connectToRemoteTask',
            'onBeforeRollbackTask',
            'onBeforeRollbackExecuteTask',
            'populatePenultimateReleaseNameTask',
            'renamePenultimateReleaseTask',
            'updateCurrentSymbolicLinkOnRemoteTask',
            'onAfterRollbackTask',
            'onAfterRollbackExecuteTask',
            'closeConnectionTask',
        ];

        let deployer = new Deployer();

        const stubs = requiredTasks.map(taskName => {
            let stub = sinon.stub(deployer, taskName).yieldsAsync();
            return {
                stub: stub,
                name: taskName
            };
        });

        deployer.rollbackToPreviousRelease(() => {
            stubs.forEach(stub => {
                assert.ok(stub.stub.called, stub.name + ' method not called');
                stub.stub.restore();
            });
            done();
        });
    });

});

describe('Deploy - Middleware callbacks', function () {

    [
        'onBeforeDeploy',
        'onBeforeLink',
        'onAfterDeploy',
        'onAfterRollback',
    ].forEach(taskName => {
        it('should call ' + taskName + ' middleware callback', function (t, done) {
            const spy         = sinon.spy(function (context, done) {
                done();
            });
            let options       = {};
            options[taskName] = spy;
            const deployer    = new Deployer(options);

            deployer[taskName + 'Task'](() => {
                assert.ok(spy.calledOnce, taskName + 'callback not called once');
                done();
            });
        });
    });


    [
        'onBeforeDeployExecute',
        'onBeforeLinkExecute',
        'onAfterDeployExecute',
        'onAfterRollbackExecute',
    ].forEach(taskName => {

        it('should call ' + taskName + ' middleware callback - no command', function (t, done) {
            const deployer = new Deployer();
            deployer[taskName + 'Task'](done);
        });

        it('should call ' + taskName + ' middleware callback - function return no command', function (t, done) {
            const spy = sinon.spy(function (context) {
                return [];
            });

            let options       = {};
            options[taskName] = spy;
            const deployer    = new Deployer(options);
            deployer[taskName + 'Task'](() => {
                assert.ok(spy.calledOnce);
                done();
            });
        });

        it('should call ' + taskName + ' middleware callback - function return command', function (t, done) {
            let options       = {};
            options[taskName] = function (context) {
                return ['first'];
            };
            const deployer    = new Deployer(options);
            deployer.logger.setEnabled(false);

            const stub = sinon.stub(deployer.remote, 'exec').yields();

            deployer[taskName + 'Task'](() => {
                done();
            });
        });

        it('should call ' + taskName + ' middleware callback -  array command', function (t, done) {
            let options       = {};
            options[taskName] = ['first'];
            const deployer    = new Deployer(options);
            deployer.logger.setEnabled(false);

            const stub = sinon.stub(deployer.remote, 'exec').yields();

            deployer[taskName + 'Task'](() => {
                done();
            });
        });
    });
});

describe('Deploy - archive', function () {

    it('should instanciate Archiver', function (t, done) {

        const deployer = new Deployer({
            mode: 'archive'
        });
        deployer.logger.setEnabled(false);

        let stub = sinon.stub(deployer, 'createArchiver').returns({
            compress: onSuccess => onSuccess('1 KiB'),
        });

        deployer.compressReleaseTask(() => {
            assert.ok(stub.called, 'Archive mode should create archive');
            done();
        })
    });

    it('should upload archive', function (t, done) {

        const deployer = new Deployer({
            mode: 'archive'
        });
        deployer.logger.setEnabled(false);

        let stub = sinon.stub(deployer.remote, 'upload').yields();

        deployer.uploadArchiveTask(() => {
            assert.ok(stub.called, 'Archive mode should upload archive');
            done();
        });

    });

    it('should decompress archive on remote', function (t, done) {

        const deployer = new Deployer({
            mode: 'archive'
        });
        deployer.logger.setEnabled(false);

        let stub = sinon.stub(deployer.remote, 'exec').yields();

        stub.onCall(0).callsArg(1);
        stub.onCall(1).callsArg(1);

        deployer.decompressArchiveOnRemoteTask(() => {
            done();
        });
    });
});

describe('Deploy - synchronize', function () {
    it('should not instanciate Archiver', function (t, done) {

        const deployer = new Deployer({
            mode: 'synchronize'
        });
        deployer.logger.setEnabled(false);

        let spy = sinon.spy(deployer, 'createArchiver');

        deployer.compressReleaseTask(() => {
            assert.ok(spy.notCalled, 'Synchronize mode should not compress archive');
            done();
        })
    });

    it('should not upload archive', function (t, done) {

        const deployer = new Deployer({
            mode: 'synchronize'
        });
        deployer.logger.setEnabled(false);

        let stub = sinon.stub(deployer.remote, 'upload').yields();

        deployer.uploadArchiveTask(() => {
            assert.ok(stub.notCalled, 'Synchronize mode should not upload archive');
            done();
        });

    });

    it('should not decompress archive on remote', function (t, done) {

        const deployer = new Deployer({
            mode: 'synchronize'
        });
        deployer.logger.setEnabled(false);

        let stub = sinon.spy(deployer.remote, 'exec');

        deployer.decompressArchiveOnRemoteTask(() => {
            assert.ok(stub.notCalled, 'Synchronize mode should not decompress archive on remote');
            done();
        });
    });
});

describe('Deploy - Shared symlinks', function () {

    it('should not create shared symlinks', function (t, done) {
        const deployer = new Deployer();
        deployer.logger.setEnabled(false);

        const createSymboliclinkStub = sinon.stub(deployer.remote, 'createSymboliclink').yields();

        deployer.updateSharedSymbolicLinkOnRemoteTask(() => {
            assert.ok(createSymboliclinkStub.notCalled, 'Should call Remote.createSymboliclink method');
            done();
        });

    });


    // Test multiple config
    [
        //
        {
            share: {
                'target': 'link'
            }
        },
        //
        {
            share: {
                'target': {
                    'symlink': 'link'
                }
            }
        },
    ].forEach(config => {
        it('should create shared symlinks', function (t, done) {

            const deployer = new Deployer(config);
            deployer.logger.setEnabled(false);

            const createSymboliclinkStub = sinon.stub(deployer.remote, 'createSymboliclink').yields();
            const chmodStub              = sinon.stub(deployer.remote, 'chmod').yields();

            deployer.updateSharedSymbolicLinkOnRemoteTask(() => {
                assert.ok(createSymboliclinkStub.called, 'Should call Remote.createSymboliclink method');
                assert.ok(chmodStub.notCalled, 'Should not call Remote.chmod method');
                done();
            });

        });
    });


    it('should create shared symlinks and set chmod', function (t, done) {

        const deployer = new Deployer({
            share: {
                'target': {
                    symlink: 'link',
                    mode: '0777'
                }
            }
        });
        deployer.logger.setEnabled(false);

        const createSymboliclinkStub = sinon.stub(deployer.remote, 'createSymboliclink').yields();
        const chmodStub              = sinon.stub(deployer.remote, 'chmod').yields();

        deployer.updateSharedSymbolicLinkOnRemoteTask(() => {
            assert.ok(createSymboliclinkStub.called, 'Should call Remote.createSymboliclink method');
            assert.ok(chmodStub.called, 'Should call Remote.chmod method');
            done();
        });

    });

});

describe('Deploy - create folder', function () {
    it('should not create folder on remote', function (t, done) {

        const deployer = new Deployer();
        deployer.logger.setEnabled(false);

        const createFolderStub = sinon.stub(deployer.remote, 'createFolder').yields();

        deployer.createFolderTask(() => {
            assert.ok(createFolderStub.notCalled, 'Should not call Remote.createFolder method');
            done();
        });

    });

    it('should create folder on remote', function (t, done) {

        const deployer = new Deployer({
            create: ['test']
        });
        deployer.logger.setEnabled(false);

        const createFolderStub = sinon.stub(deployer.remote, 'createFolder').yields();

        deployer.createFolderTask(() => {
            assert.ok(createFolderStub.called, 'Should call Remote.createFolder method');
            done();
        });

    });
});

describe('Deploy - make writable folder', function () {
    it('should not make writable folder on remote', function (t, done) {

        const deployer = new Deployer();
        deployer.logger.setEnabled(false);

        const chmodStub = sinon.stub(deployer.remote, 'chmod').yields();

        deployer.makeDirectoriesWritableTask(() => {
            assert.ok(chmodStub.notCalled, 'Should not call Remote.chmod method');
            done();
        });

    });

    it('should make writable folder on remote', function (t, done) {

        const deployer = new Deployer({
            makeWritable: ['test']
        });
        deployer.logger.setEnabled(false);

        const chmodStub = sinon.stub(deployer.remote, 'chmod').yields();

        deployer.makeDirectoriesWritableTask(() => {
            assert.ok(chmodStub.called, 'Should call Remote.chmod method');
            done();
        });

    });

});

describe('Deploy - make file executable', function () {
    it('should not make file executable on remote', function (t, done) {
        const deployer = new Deployer();
        deployer.logger.setEnabled(false);

        const execStub = sinon.stub(deployer.remote, 'exec').yields();

        deployer.makeFilesExecutableTask(() => {
            assert.ok(execStub.notCalled, 'Should not call Remote.exec method');
            done();
        });

    });

    it('should make file executable on remote', function (t, done) {
        const deployer = new Deployer({
            makeExecutable: ['test']
        });
        deployer.logger.setEnabled(false);

        const execStub = sinon.stub(deployer.remote, 'exec').yields();

        deployer.makeFilesExecutableTask(() => {
            assert.ok(execStub.called, 'Should call Remote.exec method');
            done();
        });

    });
});

describe('Deploy - update current symlink', function () {
    it('should update current symlink on remote', function (t, done) {
        const deployer = new Deployer();
        deployer.logger.setEnabled(false);

        const createSymboliclinkStub = sinon.stub(deployer.remote, 'createSymboliclink').yields();

        deployer.updateCurrentSymbolicLinkOnRemoteTask(() => {
            assert.ok(createSymboliclinkStub.called, 'Should call Remote.createSymboliclink method');
            done();
        });

    });
});

describe('Clean up on remote', function () {
    it('should clean up releases on remote', function (t, done) {
        const deployer = new Deployer();
        deployer.logger.setEnabled(false);

        const removeOldFoldersStub = sinon.stub(deployer.remote, 'removeOldFolders').yields();

        deployer.remoteCleanupTask(() => {
            assert.ok(removeOldFoldersStub.called, 'Should call Remote.removeOldFolders method');
            done();
        });

    });
});

describe('Delete local archive', function () {
    it('should delete local archive', function (t, done) {
        const deployer = new Deployer();
        deployer.logger.setEnabled(false);

        const unlinkStub = sinon.stub(fs, 'unlinkSync');

        deployer.deleteLocalArchiveTask(() => {
            assert.ok(unlinkStub.called, 'Should call fs.unlink method');
            unlinkStub.restore();
            done();
        });
    });

    it('should not delete local archive on synchronize mode', function (t, done) {
        const deployer = new Deployer({
            mode: 'synchronize'
        });
        deployer.logger.setEnabled(false);

        const unlinkStub = sinon.stub(fs, 'unlinkSync');

        deployer.deleteLocalArchiveTask(() => {
            assert.ok(unlinkStub.notCalled, 'Should call fs.unlink method');
            unlinkStub.restore();
            done();
        });
    });

    it('should not delete local archive on synchronize mode', function (t, done) {
        const deployer = new Deployer({
            mode: 'archive',
            deleteLocalArchiveAfterDeployment: false,
        });
        deployer.logger.setEnabled(false);

        const unlinkStub = sinon.stub(fs, 'unlinkSync');

        deployer.deleteLocalArchiveTask(() => {
            assert.ok(unlinkStub.notCalled, 'Should call fs.unlink method');
            unlinkStub.restore();
            done();
        });
    });
});

describe('Options - defaults and aliases', function () {

    it('should use an UTC timestamp as default tag', function () {
        assert.match(Options.defaultOptions().tag, /^\d{4}-\d{2}-\d{2}-\d{2}-\d{2}-\d{2}-\d{3}-UTC$/);
    });

    it('should ignore undefined options', function () {
        const deployer = new Deployer({ password: undefined, port: 2222 });
        assert.strictEqual(deployer.options.password, '');
        assert.strictEqual(deployer.options.port, 2222);
    });

    it('should support the makeWriteable alias', function () {
        const deployer = new Deployer({ makeWriteable: ['cache'] });
        assert.deepStrictEqual(deployer.options.makeWritable, ['cache']);
    });
});

describe('Error handling', function () {

    it('should pass task errors to the callback and close the connection', function (t, done) {
        const deployer = new Deployer();
        deployer.logger.setEnabled(false);

        const end = sinon.stub();
        deployer.remote.connection = { end };
        sinon.stub(deployer, 'onBeforeConnectTask').yields();
        sinon.stub(deployer, 'connectToRemoteTask').yields();
        sinon.stub(deployer, 'onBeforeRollbackTask').yields();
        sinon.stub(deployer, 'onBeforeRollbackExecuteTask').yields();
        sinon.stub(deployer, 'populatePenultimateReleaseNameTask').yields('No previous release to rollback to');
        const renameStub = sinon.stub(deployer, 'renamePenultimateReleaseTask').yields();

        deployer.rollbackToPreviousRelease(error => {
            assert.strictEqual(error, 'No previous release to rollback to');
            assert.ok(end.calledOnce, 'The connection should be closed');
            assert.ok(renameStub.notCalled, 'Next tasks should not be executed');
            done();
        });
    });

    it('should pass null to the callback on success', function (t, done) {
        const deployer = new Deployer({ allowRemove: true });

        for (const task of ['onBeforeConnectTask', 'connectToRemoteTask', 'removeReleaseTask', 'closeConnectionTask']) {
            sinon.stub(deployer, task).yields();
        }

        deployer.removeRelease(error => {
            assert.strictEqual(error, null);
            done();
        });
    });

    it('should call the rename callback only once on error', function () {
        const deployer = new Deployer();
        deployer.logger.setEnabled(false);
        deployer.penultimateReleaseName = 'previous';

        sinon.stub(deployer.remote, 'exec').yields(new Error('mv failed'));
        const done = sinon.stub();

        deployer.renamePenultimateReleaseTask(done);

        assert.ok(done.calledOnce);
        assert.ok(done.firstCall.args[0] instanceof Error);
    });

    it('should fail when onBeforeConnect is not a function', function (t, done) {
        const deployer = new Deployer({ onBeforeConnect: 'not a function' });

        deployer.onBeforeConnectTask(error => {
            assert.match(error.message, /onBeforeConnect must be a function/);
            done();
        });
    });

    it('should stop when the compression fails', function () {
        const deployer = new Deployer({ mode: 'archive' });
        deployer.logger.setEnabled(false);

        const fatalStub = sinon.stub(deployer.logger, 'fatal');
        sinon.stub(deployer, 'createArchiver').returns({
            compress: (onSuccess, onError) => onError(new Error('disk full')),
        });
        const done = sinon.stub();

        deployer.compressReleaseTask(done);
        fatalStub.restore();

        assert.ok(fatalStub.calledOnce);
        assert.match(fatalStub.firstCall.args[0], /disk full/);
        assert.ok(done.notCalled);
    });

    it('should pass the compression level to the archiver', function () {
        const deployer = new Deployer({ mode: 'archive', compression: 9 });
        deployer.logger.setEnabled(false);

        const createArchiverSpy = sinon.stub(deployer, 'createArchiver').returns({ compress: onSuccess => onSuccess('1 KiB') });
        deployer.compressReleaseTask(() => {});

        assert.strictEqual(createArchiverSpy.firstCall.args[4], 9);
    });
});

describe('Module', function () {

    it('should be usable with require() from CommonJS', async function () {
        const { createRequire } = await import('node:module');
        const require           = createRequire(import.meta.url);

        assert.strictEqual(require('../src/ssh-deploy-release.js'), Deployer);
    });
});
