const net = require('net');
const tls = require('tls');

const TIMEOUT_MS = 20000;

class Pop3Connection {
    constructor({ host, port, security }) {
        this.host = host;
        this.port = Number(port);
        this.security = security;
        this.socket = null;
        this.buffer = '';
        this.waiters = [];
    }

    attachSocket(socket) {
        this.socket = socket;
        socket.setTimeout(TIMEOUT_MS);
        socket.on('data', chunk => {
            this.buffer += chunk.toString('utf8');
            this.flushWaiters();
        });
        socket.on('timeout', () => this.fail(new Error('POP3 timeout.')));
        socket.on('error', error => this.fail(error));
        socket.on('close', () => {
            if (this.waiters.length) this.fail(new Error('POP3 connection closed.'));
        });
    }

    flushWaiters() {
        for (const waiter of [...this.waiters]) waiter.tryResolve();
    }

    fail(error) {
        for (const waiter of this.waiters.splice(0)) waiter.reject(error);
        if (this.socket && !this.socket.destroyed) this.socket.destroy();
    }

    waitForBuffer(read) {
        return new Promise((resolve, reject) => {
            const waiter = {
                tryResolve: () => {
                    try {
                        const value = read();
                        if (value === undefined) return;
                        this.waiters = this.waiters.filter(item => item !== waiter);
                        clearTimeout(timer);
                        resolve(value);
                    } catch (error) {
                        this.waiters = this.waiters.filter(item => item !== waiter);
                        clearTimeout(timer);
                        reject(error);
                    }
                },
                reject
            };
            const timer = setTimeout(() => {
                this.waiters = this.waiters.filter(item => item !== waiter);
                reject(new Error('POP3 timeout menunggu respons server.'));
            }, TIMEOUT_MS);
            this.waiters.push(waiter);
            waiter.tryResolve();
        });
    }

    async connect() {
        const socket = this.security === 'ssl'
            ? tls.connect({ host: this.host, port: this.port, servername: this.host, rejectUnauthorized: true })
            : net.connect({ host: this.host, port: this.port });

        await new Promise((resolve, reject) => {
            const ready = () => { cleanup(); resolve(); };
            const failed = error => { cleanup(); reject(error); };
            const cleanup = () => {
                socket.removeListener('connect', ready);
                socket.removeListener('secureConnect', ready);
                socket.removeListener('error', failed);
            };
            socket.once(this.security === 'ssl' ? 'secureConnect' : 'connect', ready);
            socket.once('error', failed);
            socket.setTimeout(TIMEOUT_MS, () => failed(new Error('POP3 connection timeout.')));
        });

        this.attachSocket(socket);
        this.expectOk(await this.readLine());

        if (this.security === 'starttls') {
            await this.command('STLS');
            await this.upgradeToTls();
        }
    }

    async upgradeToTls() {
        const plainSocket = this.socket;
        plainSocket.removeAllListeners('data');
        plainSocket.removeAllListeners('timeout');
        plainSocket.removeAllListeners('close');
        plainSocket.removeAllListeners('error');

        const secureSocket = tls.connect({
            socket: plainSocket,
            servername: this.host,
            rejectUnauthorized: true
        });

        await new Promise((resolve, reject) => {
            secureSocket.once('secureConnect', resolve);
            secureSocket.once('error', reject);
            secureSocket.setTimeout(TIMEOUT_MS, () => reject(new Error('POP3 STARTTLS timeout.')));
        });
        this.buffer = '';
        this.attachSocket(secureSocket);
    }

    async login(username, password) {
        this.expectOk(await this.command(`USER ${username}`));
        this.expectOk(await this.command(`PASS ${password}`));
    }

    async uidl() {
        const response = await this.command('UIDL', true);
        return response.lines.reduce((result, line) => {
            const [number, uid] = line.trim().split(/\s+/, 2);
            if (number && uid) result[number] = uid;
            return result;
        }, {});
    }

    async retrieve(number) {
        const response = await this.command(`RETR ${number}`, true);
        return response.lines.join('\r\n');
    }

    async command(command, multiline = false) {
        this.socket.write(`${command}\r\n`);
        const status = await this.readLine();
        this.expectOk(status);
        if (!multiline) return status;

        const lines = [];
        while (true) {
            const line = await this.readLine();
            if (line === '.') break;
            lines.push(line.startsWith('..') ? line.slice(1) : line);
        }
        return { status, lines };
    }

    readLine() {
        return this.waitForBuffer(() => {
            const index = this.buffer.indexOf('\r\n');
            if (index < 0) return undefined;
            const line = this.buffer.slice(0, index);
            this.buffer = this.buffer.slice(index + 2);
            return line;
        });
    }

    expectOk(response) {
        if (!String(response).startsWith('+OK')) {
            throw new Error(String(response || 'POP3 command failed'));
        }
    }

    async close() {
        if (!this.socket || this.socket.destroyed) return;
        try {
            this.socket.write('QUIT\r\n');
            await this.readLine();
        } catch (error) {
            // The connection may already be closed; cleanup remains safe.
        } finally {
            this.socket.destroy();
        }
    }
}

const openPop3 = async account => {
    const connection = new Pop3Connection(account);
    await connection.connect();
    await connection.login(account.username, account.password);
    return connection;
};

const testPop3Connection = async account => {
    const connection = await openPop3(account);
    await connection.close();
};

const listPop3Messages = async account => {
    const connection = await openPop3(account);
    try {
        const uidls = await connection.uidl();
        const messages = Object.entries(uidls).slice(-25);
        const result = [];
        for (const [number, uid] of messages) {
            result.push({
                number: Number(number),
                uid,
                source: await connection.retrieve(number)
            });
        }
        return result;
    } finally {
        await connection.close();
    }
};

module.exports = { testPop3Connection, listPop3Messages };
