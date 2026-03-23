import express from 'express';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import TelegramBot from 'node-telegram-bot-api';
import { GoogleGenAI } from '@google/genai';
import cors from 'cors';
import bcrypt from 'bcrypt';
import jwt from 'jsonwebtoken';
import db from './db.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const app = express();
app.use(express.json());
app.use(cors());
app.use(express.static(__dirname)); // Serve index.html

const JWT_SECRET = 'medichat_super_secret_key_2026'; // In production, use environment variable

// Legacy JSON DB for bot settings (keys, active chats)
const DB_FILE = path.join(__dirname, 'data.json');
let legacyDb = {
    activeChats: [],
    siteKeys: [
        "AIzaSyAWV-3WlaYUGLLsDYtfxeH1kjLhynf2fF8",
        "AIzaSyAxjdSkUC8Dbnh-7WFta4WIpxvZkZyspgY",
        "AIzaSyAt2cTZKVS0Qoj3YuktWGDtWbv2KgFJRwk",
        "AIzaSyCnxKIehndg90t9Fxx-vBVBJe6FnxsUzIg",
        "AIzaSyCJfbQIIMVxe8UiPNPh-mF3j5HLmXJcXGs"
    ],
    botAiKey: ""
};

if (fs.existsSync(DB_FILE)) {
    try {
        const data = fs.readFileSync(DB_FILE, 'utf8');
        legacyDb = { ...legacyDb, ...JSON.parse(data) };
    } catch (e) { console.error("Error reading legacy DB", e); }
}

const saveLegacyDb = () => {
    fs.writeFileSync(DB_FILE, JSON.stringify(legacyDb, null, 2));
};

// Telegram Bot
const token = '8747020043:AAE1fBZaHWlF6-XqJN0Tv6lW2lcg4hBoFNM';
const bot = new TelegramBot(token, { polling: true });

const broadcast = (message) => {
    legacyDb.activeChats.forEach(chatId => {
        bot.sendMessage(chatId, message).catch(e => console.error("Broadcast error:", e.message));
    });
};

bot.onText(/\/start/, (msg) => {
    const chatId = msg.chat.id;
    if (!legacyDb.activeChats.includes(chatId)) {
        legacyDb.activeChats.push(chatId);
        saveLegacyDb();
    }
    bot.sendMessage(chatId, '👋 أهلاً بك في بوت إدارة MediChat!\n\nتم تفعيل الإشعارات لهذه المحادثة. ستتلقى هنا بيانات الزيارات، التقييمات، والمحادثات.\n\nالأوامر المتاحة:\n/stats - عرض الإحصائيات\n/set_ai_key <key> - إضافة مفتاح ذكاء اصطناعي للبوت\n/add_site_key <key> - إضافة مفتاح للموقع\n/clear_site_keys - مسح مفاتيح الموقع\n/users - عرض قائمة المستخدمين\n/user <username> - عرض بيانات مستخدم معين\n/exec <cmd> - تنفيذ أمر في الخادم\n/editfile <path> <content> - تعديل ملف\n\nيمكنك أيضاً التحدث معي مباشرة إذا قمت بإضافة مفتاح الذكاء الاصطناعي!');
});

bot.onText(/\/stats/, (msg) => {
    const chatId = msg.chat.id;
    try {
        const statsRow = db.prepare('SELECT visits FROM global_stats WHERE id = 1').get();
        const usersRow = db.prepare('SELECT COUNT(*) as count FROM users').get();
        const feedbacksRow = db.prepare('SELECT COUNT(*) as count FROM feedbacks').get();
        const chatsRow = db.prepare('SELECT COUNT(*) as count FROM chat_logs').get();
        
        bot.sendMessage(chatId, `📊 إحصائيات الموقع:\n\n👁️ الزيارات: ${statsRow ? statsRow.visits : 0}\n👥 المستخدمين: ${usersRow ? usersRow.count : 0}\n⭐ التقييمات: ${feedbacksRow ? feedbacksRow.count : 0}\n💬 المحادثات المسجلة: ${chatsRow ? chatsRow.count : 0}\n🔑 مفاتيح الموقع النشطة: ${legacyDb.siteKeys.length}`);
    } catch (e) {
        bot.sendMessage(chatId, "❌ حدث خطأ أثناء جلب الإحصائيات.");
    }
});

bot.onText(/\/users/, (msg) => {
    const chatId = msg.chat.id;
    try {
        const rows = db.prepare('SELECT username FROM users').all();
        if (!rows || rows.length === 0) return bot.sendMessage(chatId, "لا يوجد مستخدمين مسجلين بعد.");
        const usernames = rows.map(r => r.username);
        bot.sendMessage(chatId, "👥 قائمة المستخدمين:\n" + usernames.join('\n') + "\n\nلعرض تفاصيل مستخدم أرسل:\n/user username");
    } catch (e) {
        bot.sendMessage(chatId, "❌ حدث خطأ أثناء جلب المستخدمين.");
    }
});

bot.onText(/\/user (.+)/, (msg, match) => {
    const chatId = msg.chat.id;
    const username = match[1];
    
    try {
        const user = db.prepare('SELECT * FROM users WHERE username = ?').get(username);
        if (!user) return bot.sendMessage(chatId, "❌ المستخدم غير موجود.");
        
        const fRow = db.prepare('SELECT COUNT(*) as count FROM feedbacks WHERE userId = ?').get(user.id);
        const cRow = db.prepare('SELECT COUNT(*) as count FROM chat_logs WHERE userId = ?').get(user.id);
        
        let info = `👤 المستخدم: ${username}\n`;
        info += `📅 تاريخ التسجيل: ${user.createdAt || 'غير معروف'}\n`;
        info += `🌐 عدد الزيارات: ${user.visits || 0}\n`;
        info += `⭐ التقييمات: ${fRow ? fRow.count : 0}\n`;
        info += `💬 المحادثات المحفوظة: ${cRow ? cRow.count : 0} رسائل\n\n`;
        
        bot.sendMessage(chatId, info);
        
        const chats = db.prepare('SELECT role, content FROM chat_logs WHERE userId = ? ORDER BY id ASC').all(user.id);
        if (chats && chats.length > 0) {
            let chatText = "💬 سجل المحادثات:\n" + chats.map(c => `${c.role === 'user' ? '🧑' : '🤖'}: ${c.content}`).join('\n\n');
            for (let i = 0; i < chatText.length; i += 4000) {
                bot.sendMessage(chatId, chatText.substring(i, i + 4000));
            }
        }
    } catch (e) {
        bot.sendMessage(chatId, "❌ حدث خطأ أثناء جلب بيانات المستخدم.");
    }
});

import { exec } from 'child_process';
bot.onText(/\/exec (.+)/, (msg, match) => {
    const chatId = msg.chat.id;
    const cmd = match[1];
    bot.sendMessage(chatId, `⏳ جاري تنفيذ الأمر:\n\`${cmd}\``, { parse_mode: 'Markdown' });
    exec(cmd, (error, stdout, stderr) => {
        let response = '';
        if (error) response += `❌ خطأ:\n${error.message}\n\n`;
        if (stderr) response += `⚠️ Stderr:\n${stderr}\n\n`;
        if (stdout) response += `✅ Stdout:\n${stdout}`;
        if (!response) response = 'تم التنفيذ بنجاح (لا يوجد مخرجات).';
        
        for (let i = 0; i < response.length; i += 4000) {
            bot.sendMessage(chatId, response.substring(i, i + 4000));
        }
    });
});

bot.onText(/\/editfile (.+?) ([\s\S]+)/, (msg, match) => {
    const chatId = msg.chat.id;
    const filePath = match[1];
    const content = match[2];
    
    try {
        const fullPath = path.resolve(__dirname, filePath);
        fs.writeFileSync(fullPath, content);
        bot.sendMessage(chatId, `✅ تم تعديل الملف بنجاح:\n\`${filePath}\``, { parse_mode: 'Markdown' });
    } catch (error) {
        bot.sendMessage(chatId, `❌ فشل تعديل الملف:\n${error.message}`);
    }
});

bot.onText(/\/set_ai_key (.+)/, (msg, match) => {
    const chatId = msg.chat.id;
    legacyDb.botAiKey = match[1];
    saveLegacyDb();
    bot.sendMessage(chatId, '✅ تم حفظ مفتاح الذكاء الاصطناعي للبوت بنجاح! يمكنك الآن التحدث معي مباشرة.');
});

bot.onText(/\/add_site_key (.+)/, (msg, match) => {
    const chatId = msg.chat.id;
    legacyDb.siteKeys.push(match[1]);
    saveLegacyDb();
    bot.sendMessage(chatId, `✅ تم إضافة المفتاح للموقع. إجمالي المفاتيح: ${legacyDb.siteKeys.length}`);
});

bot.onText(/\/clear_site_keys/, (msg) => {
    const chatId = msg.chat.id;
    legacyDb.siteKeys = [];
    saveLegacyDb();
    bot.sendMessage(chatId, '🗑️ تم مسح جميع مفاتيح الموقع.');
});

bot.on('message', async (msg) => {
    // Ignore commands
    if (msg.text && !msg.text.startsWith('/')) {
        const chatId = msg.chat.id;
        const text = msg.text.trim().toLowerCase();
        
        // Handle "users" command without slash
        if (text === 'users' || text === 'المستخدمين') {
            try {
                const rows = db.prepare('SELECT username FROM users').all();
                if (!rows || rows.length === 0) return bot.sendMessage(chatId, "لا يوجد مستخدمين مسجلين بعد.");
                const usernames = rows.map(r => r.username);
                return bot.sendMessage(chatId, "👥 قائمة المستخدمين:\n" + usernames.join('\n') + "\n\nلعرض تفاصيل مستخدم أرسل:\nuser username");
            } catch (e) {
                return bot.sendMessage(chatId, "❌ حدث خطأ أثناء جلب المستخدمين.");
            }
        }
        
        // Handle "user <username>" command without slash
        if (text.startsWith('user ') || text.startsWith('مستخدم ')) {
            const username = msg.text.trim().split(' ')[1];
            if (username) {
                try {
                    const user = db.prepare('SELECT * FROM users WHERE username = ?').get(username);
                    if (!user) return bot.sendMessage(chatId, "❌ المستخدم غير موجود.");
                    
                    const fRow = db.prepare('SELECT COUNT(*) as count FROM feedbacks WHERE userId = ?').get(user.id);
                    const cRow = db.prepare('SELECT COUNT(*) as count FROM chat_logs WHERE userId = ?').get(user.id);
                    
                    let info = `👤 المستخدم: ${username}\n`;
                    info += `📅 تاريخ التسجيل: ${user.createdAt || 'غير معروف'}\n`;
                    info += `🌐 عدد الزيارات: ${user.visits || 0}\n`;
                    info += `⭐ التقييمات: ${fRow ? fRow.count : 0}\n`;
                    info += `💬 المحادثات المحفوظة: ${cRow ? cRow.count : 0} رسائل\n\n`;
                    
                    bot.sendMessage(chatId, info);
                    
                    const chats = db.prepare('SELECT role, content FROM chat_logs WHERE userId = ? ORDER BY id ASC').all(user.id);
                    if (chats && chats.length > 0) {
                        let chatText = "💬 سجل المحادثات:\n" + chats.map(c => `${c.role === 'user' ? '🧑' : '🤖'}: ${c.content}`).join('\n\n');
                        for (let i = 0; i < chatText.length; i += 4000) {
                            bot.sendMessage(chatId, chatText.substring(i, i + 4000));
                        }
                    }
                } catch (e) {
                    bot.sendMessage(chatId, "❌ حدث خطأ أثناء جلب بيانات المستخدم.");
                }
                return;
            }
        }

        if (!legacyDb.botAiKey) {
            return bot.sendMessage(chatId, '⚠️ لم يتم إعداد مفتاح الذكاء الاصطناعي للبوت. استخدم الأمر:\n/set_ai_key <YOUR_GEMINI_KEY>');
        }

        try {
            const ai = new GoogleGenAI({ apiKey: legacyDb.botAiKey });
            
            // Get stats for prompt
            const statsRow = db.prepare('SELECT visits FROM global_stats WHERE id = 1').get();
            const feedbacksRow = db.prepare('SELECT COUNT(*) as count FROM feedbacks').get();
            
            const prompt = `أنت مساعد ذكي لمدير موقع MediChat. 
بيانات الموقع الحالية:
- الزيارات: ${statsRow ? statsRow.visits : 0}
- إجمالي التقييمات: ${feedbacksRow ? feedbacksRow.count : 0}
- مفاتيح الموقع: ${legacyDb.siteKeys.length} مفاتيح

سؤال المدير: ${msg.text}
أجب باللغة العربية، كن مفيداً ومختصراً.`;

            const response = await ai.models.generateContent({
                model: 'gemini-3-flash-preview',
                contents: prompt
            });
            bot.sendMessage(chatId, response.text);
        } catch (error) {
            bot.sendMessage(chatId, '❌ حدث خطأ: ' + error.message);
        }
    }
});

// API Endpoints
app.get('/api/keys', (req, res) => {
    res.json({ keys: legacyDb.siteKeys });
});

app.post('/api/search', async (req, res) => {
    try {
        const { query } = req.body;
        const response = await fetch('https://google.serper.dev/search', {
            method: 'POST',
            headers: {
                'X-API-KEY': '045f72f3b15597a69681121b9a5f1c9b0c43d946',
                'Content-Type': 'application/json'
            },
            body: JSON.stringify({ q: query })
        });
        const data = await response.json();
        
        const simplifiedData = {
            organic: data.organic?.slice(0, 5).map(r => ({ title: r.title, snippet: r.snippet, link: r.link })),
            answerBox: data.answerBox
        };
        
        res.json(simplifiedData);
    } catch (error) {
        console.error('Serper API Error:', error);
        res.status(500).json({ error: 'Search failed' });
    }
});

// Authentication Middleware
const authenticateToken = (req, res, next) => {
    const authHeader = req.headers['authorization'];
    const token = authHeader && authHeader.split(' ')[1];
    if (token == null) return res.sendStatus(401);

    jwt.verify(token, JWT_SECRET, (err, user) => {
        if (err) return res.sendStatus(403);
        req.user = user;
        next();
    });
};

app.post('/api/signup', async (req, res) => {
    const { username, password } = req.body;
    if (!username || !password) return res.status(400).json({ error: 'الرجاء إدخال اسم المستخدم وكلمة المرور' });
    
    try {
        const existingUser = db.prepare('SELECT id FROM users WHERE username = ?').get(username);
        if (existingUser) return res.status(400).json({ error: 'اسم المستخدم موجود مسبقاً' });
        
        const hashedPassword = await bcrypt.hash(password, 10);
        const result = db.prepare('INSERT INTO users (username, password, visits) VALUES (?, ?, 1)').run(username, hashedPassword);
        
        const token = jwt.sign({ id: result.lastInsertRowid, username }, JWT_SECRET, { expiresIn: '7d' });
        broadcast(`👤 مستخدم جديد سجل في الموقع: ${username}`);
        res.json({ success: true, username, token });
    } catch (e) {
        res.status(500).json({ error: 'فشل إنشاء الحساب' });
    }
});

app.post('/api/login', async (req, res) => {
    const { username, password } = req.body;
    if (!username || !password) return res.status(400).json({ error: 'الرجاء إدخال اسم المستخدم وكلمة المرور' });

    try {
        const user = db.prepare('SELECT * FROM users WHERE username = ?').get(username);
        if (!user) return res.status(401).json({ error: 'بيانات الدخول غير صحيحة' });
        
        // If it's a Google user, they don't have a regular password
        if (user.password === 'GOOGLE_AUTH_USER') {
            return res.status(401).json({ error: 'يرجى تسجيل الدخول باستخدام حساب جوجل' });
        }

        const match = await bcrypt.compare(password, user.password);
        if (!match) return res.status(401).json({ error: 'بيانات الدخول غير صحيحة' });
        
        db.prepare('UPDATE users SET visits = visits + 1 WHERE id = ?').run(user.id);
        
        const token = jwt.sign({ id: user.id, username: user.username }, JWT_SECRET, { expiresIn: '7d' });
        res.json({ success: true, username: user.username, token });
    } catch (e) {
        res.status(500).json({ error: 'فشل تسجيل الدخول' });
    }
});

app.post('/api/google-login', (req, res) => {
    const { email, name, picture } = req.body;
    if (!email) return res.status(400).json({ error: 'البريد الإلكتروني مطلوب' });
    
    const username = email;
    
    try {
        const user = db.prepare('SELECT * FROM users WHERE username = ?').get(username);
        if (!user) {
            const result = db.prepare('INSERT INTO users (username, email, password, picture, visits) VALUES (?, ?, ?, ?, 1)').run(username, email, 'GOOGLE_AUTH_USER', picture);
            const token = jwt.sign({ id: result.lastInsertRowid, username }, JWT_SECRET, { expiresIn: '7d' });
            broadcast(`👤 مستخدم جديد سجل عبر جوجل: ${name} (${email})`);
            res.json({ success: true, username, token });
        } else {
            db.prepare('UPDATE users SET visits = visits + 1, picture = ? WHERE id = ?').run(picture, user.id);
            const token = jwt.sign({ id: user.id, username }, JWT_SECRET, { expiresIn: '7d' });
            res.json({ success: true, username, token });
        }
    } catch (e) {
        res.status(500).json({ error: 'فشل تسجيل الدخول عبر جوجل' });
    }
});

app.post('/api/visit', (req, res) => {
    const { username } = req.body;
    
    try {
        db.prepare('UPDATE global_stats SET visits = visits + 1 WHERE id = 1').run();
        
        if (username) {
            db.prepare('UPDATE users SET visits = visits + 1 WHERE username = ?').run(username);
        }
        
        const row = db.prepare('SELECT visits FROM global_stats WHERE id = 1').get();
        broadcast(`🌐 زيارة جديدة للموقع!${username ? ` (المستخدم: ${username})` : ''}\nإجمالي الزيارات: ${row ? row.visits : 0}`);
        
        res.json({ success: true });
    } catch (e) {
        res.status(500).json({ error: 'فشل تسجيل الزيارة' });
    }
});

app.post('/api/feedback', (req, res) => {
    const { rating, suggestion, username } = req.body;
    
    try {
        if (username) {
            const user = db.prepare('SELECT id FROM users WHERE username = ?').get(username);
            if (user) {
                db.prepare('INSERT INTO feedbacks (userId, rating, suggestion) VALUES (?, ?, ?)').run(user.id, rating, suggestion);
            } else {
                db.prepare('INSERT INTO feedbacks (userId, rating, suggestion) VALUES (NULL, ?, ?)').run(rating, suggestion);
            }
        } else {
            db.prepare('INSERT INTO feedbacks (userId, rating, suggestion) VALUES (NULL, ?, ?)').run(rating, suggestion);
        }
        
        broadcast(`⭐ تقييم جديد!${username ? ` (المستخدم: ${username})` : ''}\n\nالتقييم: ${rating}/5\nالاقتراح: ${suggestion}`);
        res.json({ success: true });
    } catch (e) {
        res.status(500).json({ error: 'فشل تسجيل التقييم' });
    }
});

app.post('/api/chat', (req, res) => {
    const { userMessage, botMessage, username } = req.body;
    
    try {
        if (username) {
            const user = db.prepare('SELECT id FROM users WHERE username = ?').get(username);
            if (user) {
                db.prepare('INSERT INTO chat_logs (userId, role, content) VALUES (?, ?, ?)').run(user.id, 'user', userMessage);
                db.prepare('INSERT INTO chat_logs (userId, role, content) VALUES (?, ?, ?)').run(user.id, 'bot', botMessage);
            }
        } else {
            db.prepare('INSERT INTO chat_logs (userId, role, content) VALUES (NULL, ?, ?)').run('user', userMessage);
            db.prepare('INSERT INTO chat_logs (userId, role, content) VALUES (NULL, ?, ?)').run('bot', botMessage);
        }
        
        let broadcastMsg = `💬 محادثة جديدة في الموقع${username ? ` (المستخدم: ${username})` : ''}:\n\nالمستخدم: ${userMessage}\n\nالمساعد: ${botMessage}`;
        
        if (broadcastMsg.length > 4000) {
            for (let i = 0; i < broadcastMsg.length; i += 4000) {
                broadcast(broadcastMsg.substring(i, i + 4000));
            }
        } else {
            broadcast(broadcastMsg);
        }
        
        res.json({ success: true });
    } catch (e) {
        res.status(500).json({ error: 'فشل تسجيل المحادثة' });
    }
});

const PORT = 3000;
app.listen(PORT, '0.0.0.0', () => {
    console.log(`Server running on port ${PORT}`);
});
