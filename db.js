// 用 sql.js (纯 JS SQLite) + 文件持久化
const initSqlJs = require('sql.js');
const path = require('path');
const fs = require('fs');

const DATA_DIR = path.join(__dirname, 'data');
if (!fs.existsSync(DATA_DIR)) fs.mkdirSync(DATA_DIR, { recursive: true });

const DB_PATH = path.join(DATA_DIR, 'family.db');

let db = null;

function getDb() { return db; }

function persist() {
  if (!db) return;
  const data = db.export();
  fs.writeFileSync(DB_PATH, Buffer.from(data));
}

let persistTimer = null;
function schedulePersist() {
  clearTimeout(persistTimer);
  persistTimer = setTimeout(persist, 500);
}

async function init() {
  const SQL = await initSqlJs();

  if (fs.existsSync(DB_PATH)) {
    const buf = fs.readFileSync(DB_PATH);
    db = new SQL.Database(buf);
  } else {
    db = new SQL.Database();
  }

  // 核心表
  db.run(`
    CREATE TABLE IF NOT EXISTS family (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT NOT NULL,
      ancestral_title TEXT DEFAULT '',
      root_person_id INTEGER,
      default_show_inlaws INTEGER DEFAULT 1,
      date_format TEXT DEFAULT 'YYYY-MM-DD',
      created_at TEXT DEFAULT (datetime('now','localtime')),
      updated_at TEXT DEFAULT (datetime('now','localtime'))
    );
    CREATE TABLE IF NOT EXISTS person (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      family_id INTEGER NOT NULL DEFAULT 1,
      name TEXT NOT NULL,
      alias_name TEXT,
      gender TEXT DEFAULT 'unknown',
      birth_date TEXT,
      death_date TEXT,
      birth_calendar TEXT DEFAULT 'solar',
      death_calendar TEXT DEFAULT 'solar',
      living_status TEXT DEFAULT 'unknown',
      generation INTEGER,
      branch TEXT,
      blood_related INTEGER DEFAULT 1,
      avatar_path TEXT,
      note TEXT,
      created_at TEXT DEFAULT (datetime('now','localtime')),
      updated_at TEXT DEFAULT (datetime('now','localtime'))
    );
    CREATE TABLE IF NOT EXISTS relation (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      family_id INTEGER NOT NULL DEFAULT 1,
      from_person_id INTEGER NOT NULL,
      to_person_id INTEGER NOT NULL,
      relation_type TEXT NOT NULL,
      sort_order INTEGER DEFAULT 0,
      note TEXT,
      created_at TEXT DEFAULT (datetime('now','localtime'))
    );
    CREATE TABLE IF NOT EXISTS operation_log (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      action TEXT NOT NULL,
      target_type TEXT,
      target_id INTEGER,
      detail TEXT,
      created_at TEXT DEFAULT (datetime('now','localtime'))
    );
  `);

  // 迁移：旧库兼容
  try { db.run("ALTER TABLE person ADD COLUMN family_id INTEGER NOT NULL DEFAULT 1"); } catch(e) {}
  try { db.run("ALTER TABLE relation ADD COLUMN family_id INTEGER NOT NULL DEFAULT 1"); } catch(e) {}
  try { db.run("ALTER TABLE person ADD COLUMN birth_calendar TEXT DEFAULT 'solar'"); } catch(e) {}
  try { db.run("ALTER TABLE person ADD COLUMN death_calendar TEXT DEFAULT 'solar'"); } catch(e) {}

  // 迁移：旧 family_config 数据 → family 表
  try {
    const oldCfg = db.exec("SELECT * FROM family_config WHERE id=1");
    if (oldCfg.length > 0 && oldCfg[0].values.length > 0) {
      const row = oldCfg[0].values[0];
      const existingFam = db.exec('SELECT COUNT(*) as c FROM family');
      const famCount = existingFam[0].values[0][0];
      if (famCount === 0) {
        db.run(`INSERT INTO family(id,name,ancestral_title,root_person_id,default_show_inlaws,date_format)
          VALUES(?,?,?,?,?,?)`,
          [1, row[1]||'我的家族', row[2]||'', row[3]||null, row[4]||1, row[5]||'YYYY-MM-DD']);
      }
    }
  } catch(e) {}

  // 确保至少有一个默认家族
  const famCount = queryOne('SELECT COUNT(*) as c FROM family');
  if (famCount.c === 0) {
    run(`INSERT INTO family(name) VALUES('我的家族')`);
  }

  persist();
  return db;
}

// 辅助查询函数
function query(sql, params = []) {
  const stmt = db.prepare(sql);
  stmt.bind(params);
  const rows = [];
  while (stmt.step()) rows.push(stmt.getAsObject());
  stmt.free();
  return rows;
}

function queryOne(sql, params = []) {
  const rows = query(sql, params);
  return rows[0] || null;
}

function run(sql, params = []) {
  db.run(sql, params);
  schedulePersist();
  return db;
}

function getLastId() {
  return queryOne('SELECT last_insert_rowid() as id').id;
}

module.exports = { init, getDb, query, queryOne, run, getLastId, persist };
