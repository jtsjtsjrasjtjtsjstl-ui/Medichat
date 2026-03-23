import Database from 'better-sqlite3';
import { fileURLToPath } from 'url';
import path from 'path';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const dbPath = path.join(__dirname, 'database.sqlite');
const db = new Database(dbPath);

// Create tables
db.exec(`
    CREATE TABLE IF NOT EXISTS users (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        username TEXT UNIQUE,
        email TEXT UNIQUE,
        password TEXT,
        picture TEXT,
        createdAt DATETIME DEFAULT CURRENT_TIMESTAMP,
        visits INTEGER DEFAULT 0
    );

    CREATE TABLE IF NOT EXISTS feedbacks (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        userId INTEGER,
        rating INTEGER,
        suggestion TEXT,
        createdAt DATETIME DEFAULT CURRENT_TIMESTAMP,
        FOREIGN KEY(userId) REFERENCES users(id)
    );

    CREATE TABLE IF NOT EXISTS chat_logs (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        userId INTEGER,
        role TEXT,
        content TEXT,
        createdAt DATETIME DEFAULT CURRENT_TIMESTAMP,
        FOREIGN KEY(userId) REFERENCES users(id)
    );

    CREATE TABLE IF NOT EXISTS global_stats (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        visits INTEGER DEFAULT 0
    );
`);

// Initialize global stats if empty
const statsRow = db.prepare('SELECT * FROM global_stats WHERE id = 1').get();
if (!statsRow) {
    db.prepare('INSERT INTO global_stats (id, visits) VALUES (1, 0)').run();
}

export default db;
