import fs          from 'node:fs';
import path        from 'node:path';
import { create }  from 'tar';
import yazl        from 'yazl';
import humanFormat from 'human-format';

/**
 * Archiver
 * @type {Archiver}
 */
export default class Archiver {


    /**
     *
     * @param type string 'zip' | 'tar'
     * @param fileName string
     * @param src string Source to compress
     * @param excludeList [] List of glob patterns to exclude (relative to src)
     * @param compression boolean|number Compression level (0-9), true for default level, false to disable
     */
    constructor(type, fileName, src, excludeList, compression = true) {
        this.type        = type;
        this.src         = src;
        this.excludeList = excludeList || [];
        this.fileName    = fileName;
        this.compression = compression;
    }


    /**
     * Compress
     * @param onSuccess fn(filesize)
     * @param onError fn(err)
     */
    compress(onSuccess, onError) {
        const compressPromise = new Promise(resolve => {
            if (this.type === 'tar') {
                resolve(this.createTarArchive());
            } else if (this.type === 'zip') {
                resolve(this.createZipArchive());
            } else {
                throw new Error(`Archive type "${this.type}" not supported.`);
            }
        });

        compressPromise
            .then(() => {
                const fileSize = fs.statSync(this.fileName).size;
                onSuccess(humanFormat(fileSize, { scale: 'binary', unit: 'B' }));
            })
            .catch(onError);
    }


    /**
     * Create a tar.gz archive
     * @returns {Promise}
     */
    createTarArchive() {
        const level = this.getCompressionLevel();

        return create(
            {
                file:   this.fileName,
                cwd:    this.src,
                gzip:   level === undefined ? true : { level },
                filter: (entryPath, stat) => !this.isExcluded(toPosixPath(entryPath), stat.isDirectory()),
            },
            fs.readdirSync(this.src)
        );
    }


    /**
     * Create a zip archive
     * @returns {Promise}
     */
    createZipArchive() {
        return new Promise((resolve, reject) => {
            const zipFile = new yazl.ZipFile();
            const level   = this.getCompressionLevel();
            const options = level === undefined ? {} : { compressionLevel: level };

            const output = fs.createWriteStream(this.fileName);
            output.on('close', resolve);
            output.on('error', reject);
            zipFile.outputStream.on('error', reject);
            zipFile.outputStream.pipe(output);

            try {
                for (const entry of this.listEntries()) {
                    if (entry.isDirectory) {
                        zipFile.addEmptyDirectory(entry.relativePath);
                    } else {
                        zipFile.addFile(entry.absolutePath, entry.relativePath, options);
                    }
                }
            } catch (error) {
                reject(error);
                return;
            }

            zipFile.end();
        });
    }


    /**
     * List files and directories to archive, recursively
     * @param relativeDirectory
     * @returns {Generator<{absolutePath: string, relativePath: string, isDirectory: boolean}>}
     */
    * listEntries(relativeDirectory = '') {
        const absoluteDirectory = path.join(this.src, relativeDirectory);

        for (const dirent of fs.readdirSync(absoluteDirectory, { withFileTypes: true })) {
            const relativePath = relativeDirectory ? `${relativeDirectory}/${dirent.name}` : dirent.name;
            const absolutePath = path.join(absoluteDirectory, dirent.name);
            const isDirectory  = dirent.isDirectory();

            if (this.isExcluded(relativePath, isDirectory)) {
                continue;
            }

            yield { absolutePath, relativePath, isDirectory };

            if (isDirectory) {
                yield* this.listEntries(relativePath);
            }
        }
    }


    /**
     * Check if a path (relative to src, POSIX separators) must be excluded
     * A directory is excluded if a pattern matches it or all its content (ex: "folder/**")
     * @param relativePath
     * @param isDirectory
     * @returns {boolean}
     */
    isExcluded(relativePath, isDirectory) {
        relativePath = relativePath.replace(/^\.\//, '');

        return this.getExcludePatterns().some(pattern =>
            path.posix.matchesGlob(relativePath, pattern)
            || (isDirectory && pattern.endsWith('/**') && path.posix.matchesGlob(relativePath, pattern.slice(0, -3)))
        );
    }


    /**
     * Exclude patterns, including the archive itself if it is created inside src
     * @returns {string[]}
     */
    getExcludePatterns() {
        const archivePath = toPosixPath(path.relative(path.resolve(this.src), path.resolve(this.fileName)));

        if (archivePath.startsWith('..') || path.isAbsolute(archivePath)) {
            return this.excludeList;
        }

        return [...this.excludeList, archivePath];
    }


    /**
     * Compression level, undefined for the default level
     * @returns {number|undefined}
     */
    getCompressionLevel() {
        if (this.compression === false) {
            return 0;
        }

        if (typeof this.compression === 'number') {
            return this.compression;
        }

        return undefined;
    }

}


/**
 * Convert a path to POSIX separators
 * @param filePath
 * @returns {string}
 */
function toPosixPath(filePath) {
    return filePath.split(path.sep).join('/');
}
