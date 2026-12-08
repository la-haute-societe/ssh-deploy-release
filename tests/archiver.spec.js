import { describe, it, beforeEach, afterEach } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { list } from 'tar';
import yauzl from 'yauzl';

import Archiver from '../src/Archiver.js';


/**
 * Compress and return a promise
 */
function compress(archiver) {
    return new Promise((resolve, reject) => archiver.compress(resolve, reject));
}

/**
 * List entries of a tar.gz archive (without trailing slash for directories)
 */
async function listTarEntries(file) {
    const entries = [];
    await list({ file, onEntry: entry => entries.push(entry.path.replace(/^\.\//, '').replace(/\/$/, '')) });
    return entries.sort();
}

/**
 * List entries of a zip archive (without trailing slash for directories)
 */
async function listZipEntries(file) {
    const zipFile = await new Promise((resolve, reject) => {
        yauzl.open(file, (error, zip) => error ? reject(error) : resolve(zip));
    });

    const entries = [];
    zipFile.on('entry', entry => entries.push(entry.fileName.replace(/\/$/, '')));
    await new Promise(resolve => zipFile.on('end', resolve));

    return entries.sort();
}


describe('Archiver', function () {
    let workingDirectory;
    let sourceDirectory;

    beforeEach(function () {
        workingDirectory = fs.mkdtempSync(path.join(os.tmpdir(), 'ssh-deploy-release-'));
        sourceDirectory  = path.join(workingDirectory, 'www');

        for (const file of [
            'index.html',
            '.htaccess',
            'assets/app.js',
            'assets/app.js.map',
            'exclude-this/01.txt',
            'exclude-this/sub/02.txt',
        ]) {
            fs.mkdirSync(path.dirname(path.join(sourceDirectory, file)), { recursive: true });
            fs.writeFileSync(path.join(sourceDirectory, file), 'content of ' + file + '\n'.repeat(2000));
        }
        fs.mkdirSync(path.join(sourceDirectory, 'empty'));
    });

    afterEach(function () {
        fs.rmSync(workingDirectory, { recursive: true, force: true });
    });


    for (const [type, listEntries] of [['tar', listTarEntries], ['zip', listZipEntries]]) {

        describe(type, function () {

            it('should archive all files, including dotfiles and empty folders', async function () {
                const archiveFile = path.join(workingDirectory, 'release.' + type);

                await compress(new Archiver(type, archiveFile, sourceDirectory, []));

                assert.deepStrictEqual(await listEntries(archiveFile), [
                    '.htaccess',
                    'assets',
                    'assets/app.js',
                    'assets/app.js.map',
                    'empty',
                    'exclude-this',
                    'exclude-this/01.txt',
                    'exclude-this/sub',
                    'exclude-this/sub/02.txt',
                    'index.html',
                ]);
            });

            it('should not archive excluded files and folders', async function () {
                const archiveFile = path.join(workingDirectory, 'release.' + type);

                await compress(new Archiver(type, archiveFile, sourceDirectory, ['exclude-this/**', '**/*.map']));

                assert.deepStrictEqual(await listEntries(archiveFile), [
                    '.htaccess',
                    'assets',
                    'assets/app.js',
                    'empty',
                    'index.html',
                ]);
            });

            it('should not archive the archive itself when it is created in the source folder (#19)', async function () {
                const archiveFile = path.join(sourceDirectory, 'release.' + type);

                await compress(new Archiver(type, archiveFile, sourceDirectory, ['exclude-this/**']));

                const entries = await listEntries(archiveFile);
                assert.ok(!entries.includes('release.' + type), 'The archive should not contain itself');
                assert.ok(entries.includes('index.html'));
            });

            it('should work with a relative source path', async function () {
                const archiveFile = path.join(workingDirectory, 'release.' + type);

                await compress(new Archiver(type, archiveFile, path.relative(process.cwd(), sourceDirectory), []));

                assert.ok((await listEntries(archiveFile)).includes('assets/app.js'));
            });

            it('should use the compression level (#22)', async function () {
                const storedArchiveFile     = path.join(workingDirectory, 'stored.' + type);
                const compressedArchiveFile = path.join(workingDirectory, 'compressed.' + type);

                await compress(new Archiver(type, storedArchiveFile, sourceDirectory, [], 0));
                await compress(new Archiver(type, compressedArchiveFile, sourceDirectory, [], 9));

                assert.ok(
                    fs.statSync(storedArchiveFile).size > fs.statSync(compressedArchiveFile).size * 2,
                    'An archive with compression level 0 should be much bigger than with level 9'
                );
            });

            it('should give the archive size to the success callback', async function () {
                const archiveFile = path.join(workingDirectory, 'release.' + type);

                const fileSize = await compress(new Archiver(type, archiveFile, sourceDirectory, []));

                assert.match(fileSize, /^\d+(\.\d+)? [KM]?i?B$/);
            });
        });
    }


    it('should call the error callback for an unsupported archive type', async function () {
        const archiver = new Archiver('rar', path.join(workingDirectory, 'release.rar'), sourceDirectory, []);

        await assert.rejects(compress(archiver), /not supported/);
    });

    it('should call the error callback when the source folder does not exist', async function () {
        const archiver = new Archiver('zip', path.join(workingDirectory, 'release.zip'), path.join(workingDirectory, 'nope'), []);

        await assert.rejects(compress(archiver), /ENOENT/);
    });
});
