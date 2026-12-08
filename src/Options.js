const timestamp = new Date().toISOString().replace(/[T:.]/g, '-').replace('Z', '-UTC');


/**
 * Options
 * @type {Options}
 */
export default class Options {

    static defaultOptions() {
        return {
            debug: false,

            // Deployment mode ('archive' or 'synchronize')
            mode: 'archive',
            archiveName: 'release.tar.gz',

            // Archive type : 'zip' or 'tar'
            archiveType: 'tar',
            deleteLocalArchiveAfterDeployment: true,

            // SSH / SCP connection
            port: 22,
            host: '',
            username: '',
            password: '',
            privateKeyFile: null,
            readyTimeout: 20000,

            // Folders / link
            currentReleaseLink: 'www',
            sharedFolder: 'shared',
            releasesFolder: 'releases',
            localPath: 'www',
            deployPath: '',
            synchronizedFolder: 'synchronized',
            rsyncOptions: '',

            // Compression (rsync and archive) : boolean or level (0-9)
            compression: true,

            // Release
            releasesToKeep: '3',
            tag: timestamp,

            // Excluded files
            exclude: [],

            // Folders to share
            share: {},

            // Directories to create
            create: [],

            // File to make writable
            makeWritable: [],

            // Files to make executable
            makeExecutable: [],

            // Allow remove release on remote
            // Warning !!
            allowRemove: false,

            // Callback
            onBeforeDeploy:   null,
            onBeforeLink:     null,
            onBeforeRollback: null,
            onAfterRollback:  null,
            onAfterDeploy:    null,
        }
    };


    /**
     * Return configuration
     * merge default prop (undefined values are ignored)
     */
    constructor(appOptions) {
        const definedAppOptions = Object.fromEntries(
            Object.entries(appOptions || {}).filter(([, value]) => value !== undefined)
        );

        this.options = {
            ...Options.defaultOptions(),
            ...definedAppOptions,
        };
        this.options = this.manageAlias(this.options);
    }

    get() {
        return this.options;
    }

    /**
     * Manage options alias
     * @param options
     */
    manageAlias(options) {
        // Fix : "makeWriteable" is an alias of "makeWritable"
        if (options.makeWriteable) {
            options.makeWritable = options.makeWriteable;
        }

        return options;
    }
}
