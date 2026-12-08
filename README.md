# ssh-deploy-release

[![npm version](https://img.shields.io/npm/v/ssh-deploy-release.svg)](https://www.npmjs.com/package/ssh-deploy-release)
[![npm beta version](https://img.shields.io/npm/v/ssh-deploy-release/beta.svg)](https://www.npmjs.com/package/ssh-deploy-release?activeTab=versions)
[![npm downloads](https://img.shields.io/npm/dm/ssh-deploy-release.svg)](https://www.npmjs.com/package/ssh-deploy-release)
[![Node.js version](https://img.shields.io/node/v/ssh-deploy-release.svg)](https://nodejs.org/)
[![License: MIT](https://img.shields.io/npm/l/ssh-deploy-release.svg)](LICENSE)

> Deploy releases over SSH with rsync, archive ZIP / TAR, symlinks, SFTP...

Each deployment creates a new release folder on the remote server, then switches a symbolic link to it.
Previous releases are kept, so you can roll back instantly.

```
/deployPath
    |
    ├── www --> symlink to ./releases/<currentRelease>
    |
    ├── releases
    |   ├── 2017-02-08-17-14-21-867-UTC
    |   ├── ...
    |   └── 2017-02-09-18-01-10-765-UTC
    |       ├── ...
    |       └── logs --> symlink to shared/logs
    |
    ├── synchronized --> folder synchronized with rsync
    |
    └── shared
        └── logs
```

Looking for a command line interface? Use [deployator](https://github.com/la-haute-societe/deployator).


## Table of contents

- [Features](#features)
- [Requirements](#requirements)
- [Installation](#installation)
- [Usage](#usage)
- [Options](#options)
- [Callbacks](#callbacks)
- [Known issues](#known-issues)
- [Contributing](#contributing)
- [Changelog](#changelog)
- [License](#license)


## Features

- Two deployment modes: **archive** (tar.gz or zip, uploaded with SFTP) or **synchronize** (rsync)
- Atomic switch to the new release using a symbolic link
- Shared folders between releases (logs, uploads...)
- Automatic cleanup of old releases
- Rollback to the previous release
- Hooks to execute commands on the remote server before / after each step
- Authentication with password, private key (with passphrase), ssh-agent or a custom connection (bastion...)


## Requirements

- **Node.js 22.17 or later** (Node.js 26 LTS recommended)
- On the **remote server**: a Linux (or UNIX-like) system with `tar` (GNU tar), `unzip` (zip archives only)
  and `rsync` (synchronize mode only)
- On the **local machine**, synchronize mode only: `rsync`, `ssh`, and `sshpass` when using a password
  or a private key passphrase

Due to how the deployment process is implemented on the remote environment (using shell command execution),
Windows servers are not supported.


## Installation

```sh
npm install ssh-deploy-release
```


## Usage

The package can be used both as an ES module and from CommonJS.

```js
import Deployer from 'ssh-deploy-release';
// or: const Deployer = require('ssh-deploy-release');
```

Each method accepts an optional callback. It is called with `null` on success, or with an error if a step failed
(the connection is then closed).
Errors from remote commands and connection failures are considered fatal: they are logged, and the process exits
with code `1`.


### Deploy release

```js
import Deployer from 'ssh-deploy-release';

const deployer = new Deployer({
    localPath: 'src',
    host: 'my.server.com',
    username: 'username',
    password: 'password',
    deployPath: '/var/www/vhost/path/to/project',
});

deployer.deployRelease((error) => {
    if (!error) {
        console.log('Ok !');
    }
});
```


### Remove release

The [`allowRemove`](#optionsallowremove) option must be enabled.

```js
const deployer = new Deployer({
    localPath: 'src',
    host: 'my.server.com',
    username: 'username',
    password: 'password',
    deployPath: '/var/www/vhost/path/to/project',
    allowRemove: true,
});

deployer.removeRelease(() => {
    console.log('Ok !');
});
```


### Rollback to previous release

```js
const deployer = new Deployer({
    localPath: 'src',
    host: 'my.server.com',
    username: 'username',
    password: 'password',
    deployPath: '/var/www/vhost/path/to/project',
});

deployer.rollbackToPreviousRelease(() => {
    console.log('Ok !');
});
```

The previous release will be renamed before updating the symlink of the current version, for example
`2019-01-09-10-53-35-265-UTC` will become
`2019-01-09-13-46-45-457-UTC_rollback-to_2019-01-09-10-53-35-265-UTC`.

If `rollbackToPreviousRelease` is called several times, the current version
will switch between the last two releases.
`current date + "_rollback-to_"` will be prepended to the release name on each call of
`rollbackToPreviousRelease` so be careful not to exceed the size limit of the folder name.


### Use with Grunt

Use [grunt-ssh-deploy-release](https://github.com/la-haute-societe/grunt-ssh-deploy-release).


## Options

ssh-deploy-release uses [ssh2](https://github.com/mscdex/ssh2) to handle SSH connections.
The `options` object is forwarded to `ssh2` methods,
which means you can set all [`ssh2` connection options](https://github.com/mscdex/ssh2#client-methods).

### Connection

#### options.debug
If `true`, will display all commands.

Default : `false`


#### options.port
Port used to connect to the remote server.

Default : `22`


#### options.host
Remote server hostname.


#### options.username
Username used to connect to the remote server.


#### options.password
Password used to connect to the remote server.

Default: `''`


#### options.privateKeyFile
Path of the private key used to connect to the remote server.

Default: `null`


#### options.passphrase
For an encrypted private key, this is the passphrase used to decrypt it.

Default: `null`


#### options.agent
To connect using the machine's ssh-agent. The value must be the path to the ssh-agent socket (usually available in the
`SSH_AUTH_SOCK` environment variable).


#### options.readyTimeout
SSH connection timeout duration (in milliseconds).

Default : `20000`


#### options.onKeyboardInteractive
Callback passed to `ssh2` [client event](https://github.com/mscdex/ssh2#client-events)
`keyboard-interactive`.

Type: `function (name, descr, lang, prompts, finish)`


### Deployment mode

#### options.mode
`archive` : Deploy an archive and decompress it on the remote server.

`synchronize` : Use *rsync*. Files are synchronized in the [`synchronizedFolder`](#optionssynchronizedfolder)
folder on the remote server, then copied to the release folder.

Default : `archive`


#### options.archiveType
`zip` : Use *zip* compression (`unzip` command on remote)

`tar` : Use *tar gz* compression (`tar` command on remote)

Default : `tar`


#### options.archiveName
Path of the local archive (absolute, or relative to the current working directory).
The archive is uploaded to the release folder using its file name, then deleted.

If the archive is created inside [`localPath`](#optionslocalpath), it is automatically excluded from itself.

Default : `release.tar.gz`


#### options.deleteLocalArchiveAfterDeployment
Delete the local archive after the deployment.

Default : `true`


#### options.compression
Compression used to deploy files:

- `true`: default compression level
- `false`: no compression
- an integer from `0` to `9`: compression level

In archive mode, it sets the compression level of the archive.
In synchronize mode, it enables the rsync `--compress` flag (and `--compress-level=NUM` for an integer).

Default : `true`


#### options.rsyncOptions
Additional options for the rsync process (synchronize mode).

- A string is added as-is to the command line, so it may use the shell syntax
- An array of options is escaped

Default : `''`

```js
rsyncOptions: '--exclude-from="exclude.txt" --checksum'
// or
rsyncOptions: ['--exclude-from=my excludes.txt', '--checksum']
```


### Paths

#### options.currentReleaseLink
Name of the current release symbolic link. Relative to `deployPath`.

Default : `www`


#### options.sharedFolder
Name of the folder containing shared folders. Relative to `deployPath`.

Default : `shared`


#### options.releasesFolder
Name of the folder containing releases. Relative to `deployPath`.

Default : `releases`


#### options.localPath
Name of the local folder to deploy.

Default : `www`

> [!WARNING]
> In case you need to deploy your whole project directory, do NOT set `localPath`
> to an empty string, `null` or `.`. Use `process.cwd()` to have node generate an
> absolute path.

```js
const deployer = new Deployer({
    localPath:   process.cwd(),
    host:        'my.server.com',
    username:    'username',
    password:    'password',
    deployPath:  '/var/www/vhost/path/to/project',
});
```


#### options.deployPath
Absolute path on the remote server where releases will be deployed.
Do not specify *currentReleaseLink* (or *www* folder) in this path.


#### options.synchronizedFolder
Name of the remote folder where *rsync* synchronizes the release.
Used when `mode` is `synchronize`.

Default : `synchronized`


### Releases

#### options.releasesToKeep
Number of releases to keep on the remote server.

Default : `3`


#### options.tag
Name of the release. Must be different for each release.
Can be a string or a function returning a string.

Default : the current UTC timestamp (ex: `2026-12-08-15-07-37-272-UTC`).


#### options.exclude
List of paths to **not** deploy.

Paths must be relative to `localPath`.

The format slightly differs depending on the `mode`:

  * *glob* format for `mode: 'archive'`
    In order to exclude a folder, use `**`.
    For example: `exclude: ['my-folder/**']`
    > Patterns are matched with Node.js [`path.matchesGlob()`](https://nodejs.org/api/path.html#pathmatchesglobpath-pattern).
    > Wildcards do not match names starting with a dot: use an explicit pattern for them (ex: `**/.git/**`).
  * *rsync exclude pattern* format for `mode: 'synchronize'`
    In order to exclude a folder, you simply have to list it, all of its descendants will be excluded as well.
    For example: `exclude: ['my-folder']`

For maximum portability, it's strongly advised to use both syntaxes when excluding folders.
For example: `exclude: ['my-folder/**', 'my-folder']`

Default : `[]`


#### options.share
List of folders to "share" between releases. A symlink will be created for each item.
Item can be either a string or an object (to specify the mode to set to the symlink target).

```js
share: {
    'images': 'assets/images',
    'upload': {
        symlink: 'app/upload',
        mode:    '777' // Will chmod 777 shared/upload
    }
}
```

Keys = Folder to share (relative to `sharedFolder`)

Values = Symlink path  (relative to release folder)

Default : `{}`


#### options.create
List of folders to create on the remote server.

Default : `[]`


#### options.makeWritable
List of files to make writable on the remote server. (chmod ugo+w)

Default : `[]`


#### options.makeExecutable
List of files to make executable on the remote server. (chmod ugo+x)

Default : `[]`


#### options.allowRemove
If true, the remote release folder can be deleted with `removeRelease` method.

Default: `false`


## Callbacks

### context object
The following object is passed to `onXXX` callbacks :
```js
{
    // Loaded configuration
    options: { },

    // Release
    release: {
         // Current release name
         tag: '2017-01-25-08-40-15-138-UTC',

         // Current release path on the remote server
         path: '/opt/.../releases/2017-01-25-08-40-15-138-UTC',
    },

    // Logger methods
    logger: {
        // Log fatal error and stop process
        fatal: (message) => {},

        // Log 'subhead' message
        subhead: (message) => {},

        // Log 'ok' message
        ok: (message) => {},

        // Log 'error' message and continue process
        error: (message) => {},

        // Log message, only if options.debug is true
        debug: (message) => {},

        // Log message
        log: (message) => {},

        // Start a spinner and display message
        // return a stop()
        startSpinner: (message) => { return {stop: () => {}}},
    },

    // Remote server methods
    remote: {
        // Execute command on the remote server
        exec: (command, done, showLog) => {},

        // Execute multiple commands (array) on the remote server
        execMultiple: (commands, done, showLog) => {},

        /*
         * Upload local src file to target on the remote server.
         * @param {string} src    The path to the file to upload.
         *                        May be either absolute or relative to the current working directory.
         * @param {string} target The path of the uploaded file on the remote server.
         *                        Must include the filename. The full directory hierarchy to the target must already exist.
         *                        May be either absolute or relative to the remote user home directory.
         *                        We strongly encourage you to use `options.deployPath` in your target path to produce an absolute path.
         */
        upload: (src, target, done) => {},

        // Create a symbolic link on the remote server
        createSymboliclink: (target, link, done) => {},

        // Chmod path on the remote server
        chmod: (path, mode, done) => {},

        // Create folder on the remote server
        createFolder: (path, done) => {},
    }
}
```

### Examples
*onBeforeDeploy, onBeforeLink, onAfterDeploy, onBeforeRollback, onAfterRollback options.*

#### Single command executed on remote

```js
onAfterDeploy: 'apachectl graceful'
```

**Or** with a function :

```js
onBeforeLink: context => `chgrp -R www ${context.release.path}`
```


#### List of commands executed on remote

```js
onAfterDeploy: [
    'do something on the remote server',
    'and another thing'
]
```

**Or** with a function :

```js
onBeforeLink: (context) => {
    context.logger.subhead('Fine tuning permissions on newly deployed release');
    return [
        `chgrp -R www ${context.release.path}`,
        `chmod g+w ${context.release.path}/some/path/that/needs/to/be/writable/by/www/group`,
    ];
}
```


#### Custom callback

```js
onAfterDeploy: context => {
    return new Promise((resolve, reject) => {
        setTimeout(function () {
            // Do something
            resolve();
        }, 5000);
    });
}
```


### options.onBeforeConnect
Executed before connecting to the SSH server to let you initiate a custom
connection. It must return a ssh2 Client instance, and call `onReady` when that
connection is ready.

Type: `function(context, onReady, onError, onClose): Client`

Example: SSH jumps (connecting to your deployment server through a bastion)

```js
import { Client } from 'ssh2';

const options = {
    // ...
    onBeforeConnect: (context, onReady, onError, onClose) => {
        const bastion = new Client();
        const connection = new Client();

        bastion.on('error', onError);
        bastion.on('close', onClose);
        bastion.on('ready', () => {
            bastion.forwardOut(
                '127.0.0.1',
                12345,
                'www.example.com',
                22,
                (err, stream) => {
                    if (err) {
                        context.logger.fatal(`Error connection to the bastion: ${err}`);
                        bastion.end();
                        onClose();
                        return;
                    }

                    connection.connect({
                        sock: stream,
                        user: 'www-user',
                        password: 'www-password',
                    });
                }
            );
        });

        connection.on('error', (err) => {
            context.logger.error(err);
            bastion.end();
        });
        connection.on('close', () => {
            bastion.end();
        });
        connection.on('ready', onReady);

        bastion.connect({
            host: 'bastion.example.com',
            user: 'bastion-user',
            password: 'bastion-password',
        });

        return connection;
    },
};
```

### options.onBeforeDeploy
Executed before deployment.

Type: `string | string[] | function(context, done): Promise | string | string[] | undefined`


### options.onBeforeLink
Executed before symlink creation.

Type: `string | string[] | function(context, done): Promise | string | string[] | undefined`


### options.onAfterDeploy
Executed after deployment.

Type: `string | string[] | function(context, done): Promise | string | string[] | undefined`


### options.onBeforeRollback
Executed before rollback to previous release.

Type: `string | string[] | function(context, done): Promise | string | string[] | undefined`


### options.onAfterRollback
Executed after rollback to previous release.

Type: `string | string[] | function(context, done): Promise | string | string[] | undefined`


> [!NOTE]
> Functions calling the `done` callback (instead of returning a Promise) and the `onXXXExecute` options are deprecated
> and will be removed in a future release.


## Known issues

### Command not found or not executed

A command on a callback method is not executed or not found.
Try to add `set -i && source ~/.bashrc &&` before your command :

```js
onAfterDeploy: [
    'set -i && source ~/.bashrc && my command'
]
```

See this issue : https://github.com/mscdex/ssh2/issues/77


### Host key verification

The host key of the remote server is not verified (`StrictHostKeyChecking=no` in synchronize mode).
Use the [`hostVerifier` ssh2 option](https://github.com/mscdex/ssh2#client-methods) to verify it in archive mode.


## Contributing

Issues and pull requests are welcome on [GitHub](https://github.com/la-haute-societe/ssh-deploy-release).

```sh
# Install dependencies
npm install

# Launch unit tests (Node.js test runner + Sinon.JS)
npm test

# Launch unit tests + watch
npm test -- --watch

# Launch end-to-end tests against a real SSH server (requires Docker)
npm run test:e2e
```

The source code is published as-is (native ES modules, no build step).


## Changelog

See [CHANGELOG.md](CHANGELOG.md).


## License

[MIT](LICENSE) © [La Haute Société](https://www.lahautesociete.com)
