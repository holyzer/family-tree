const express = require('express');
const path = require('path');
const fs = require('fs');
const multer = require('multer');
const cors = require('cors');
const { init, query, queryOne, run, getLastId } = require('./db');

const app = express();
const PORT = process.env.PORT || 3000;

app.use(cors());
app.use(express.json({ limit: '50mb' }));
app.use(express.urlencoded({ extended: true }));

// 强制 UTF-8 + 禁用缓存
const mimeCharset = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml; charset=utf-8',
};
app.use(express.static(path.join(__dirname, 'public'), {
  setHeaders(res, filePath) {
    const ext = path.extname(filePath).toLowerCase();
    if (mimeCharset[ext]) {
      res.setHeader('Content-Type', mimeCharset[ext]);
    }
    res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate');
    res.setHeader('Pragma', 'no-cache');
    res.setHeader('Expires', '0');
  }
}));
app.use('/images', express.static(path.join(__dirname, 'data', 'avatars')));

const avatarDir = path.join(__dirname, 'data', 'avatars');
if (!fs.existsSync(avatarDir)) fs.mkdirSync(avatarDir, { recursive: true });

const storage = multer.diskStorage({
  destination: avatarDir,
  filename: (req, file, cb) => cb(null, `avatar_${Date.now()}${path.extname(file.originalname)}`)
});
const upload = multer({ storage, limits: { fileSize: 5 * 1024 * 1024 } });

function now() { return new Date().toLocaleString('sv').replace('T', ' '); }

function logOp(action, target_type, target_id, detail) {
  try {
    run(`INSERT INTO operation_log(action,target_type,target_id,detail,created_at) VALUES(?,?,?,?,?)`,
      [action, target_type, target_id, JSON.stringify(detail), now()]);
    const cnt = queryOne('SELECT COUNT(*) as c FROM operation_log').c;
    if (cnt > 100) {
      const oldest = query('SELECT id FROM operation_log ORDER BY id ASC LIMIT ?', [cnt - 100]);
      oldest.forEach(r => run('DELETE FROM operation_log WHERE id=?', [r.id]));
    }
  } catch(e) {}
}

// 从 query 参数获取 family_id，默认 1
function getFid(req) { return parseInt(req.query.family_id) || 1; }

// ===== 家族 CRUD =====
app.get('/api/families', (req, res) => {
  res.json(query('SELECT * FROM family ORDER BY id'));
});

app.post('/api/families', (req, res) => {
  const { name } = req.body;
  if (!name) return res.status(400).json({ error: '家族名称不能为空' });
  run('INSERT INTO family(name,created_at,updated_at) VALUES(?,?,?)', [name, now(), now()]);
  const id = getLastId();
  logOp('create', 'family', id, { name });
  res.json({ id, name });
});

app.put('/api/families/:id', (req, res) => {
  const fam = queryOne('SELECT * FROM family WHERE id=?', [req.params.id]);
  if (!fam) return res.status(404).json({ error: '家族不存在' });
  const { name } = req.body;
  if (!name) return res.status(400).json({ error: '家族名称不能为空' });
  run('UPDATE family SET name=?,updated_at=? WHERE id=?', [name, now(), req.params.id]);
  res.json({ ok: true });
});

app.delete('/api/families/:id', (req, res) => {
  const id = parseInt(req.params.id);
  if (id === 1) return res.status(400).json({ error: '不能删除默认家族' });
  const fam = queryOne('SELECT * FROM family WHERE id=?', [id]);
  if (!fam) return res.status(404).json({ error: '家族不存在' });
  const cnt = queryOne('SELECT COUNT(*) as c FROM person WHERE family_id=?', [id]).c;
  if (cnt > 0) return res.status(400).json({ error: `该家族下有 ${cnt} 名成员，请先清空` });
  run('DELETE FROM family WHERE id=?', [id]);
  logOp('delete', 'family', id, { name: fam.name });
  res.json({ ok: true });
});

// ===== 成员 API =====
app.get('/api/persons', (req, res) => {
  const fid = getFid(req);
  const { keyword, gender, living_status, blood_related, generation, branch, incomplete } = req.query;
  let sql = `SELECT * FROM person WHERE family_id=?`;
  const params = [fid];
  if (keyword) { sql += ' AND (name LIKE ? OR alias_name LIKE ? OR branch LIKE ? OR note LIKE ?)'; const k=`%${keyword}%`; params.push(k,k,k,k); }
  if (gender) { sql += ' AND gender=?'; params.push(gender); }
  if (living_status) { sql += ' AND living_status=?'; params.push(living_status); }
  if (blood_related !== undefined && blood_related !== '') { sql += ' AND blood_related=?'; params.push(parseInt(blood_related)); }
  if (generation) {
    if (generation.includes('-')) { const [a,b]=generation.split('-'); sql+=' AND generation BETWEEN ? AND ?'; params.push(+a,+b); }
    else { sql += ' AND generation=?'; params.push(parseInt(generation)); }
  }
  if (branch) { sql += ' AND branch=?'; params.push(branch); }
  if (incomplete === '1') { sql += " AND (birth_date IS NULL OR birth_date='' OR gender='unknown' OR living_status='unknown')"; }
  sql += ' ORDER BY generation ASC, id ASC';
  res.json(query(sql, params));
});

app.get('/api/persons/:id', (req, res) => {
  const person = queryOne('SELECT * FROM person WHERE id=?', [req.params.id]);
  if (!person) return res.status(404).json({ error: '成员不存在' });
  const relations = query(`SELECT r.*,p.name as target_name,p.gender as target_gender,p.living_status as target_status,p.avatar_path as target_avatar FROM relation r JOIN person p ON r.to_person_id=p.id WHERE r.from_person_id=? AND r.family_id=?`, [person.id, person.family_id]);
  const relatedBy = query(`SELECT r.*,p.name as source_name,p.gender as source_gender FROM relation r JOIN person p ON r.from_person_id=p.id WHERE r.to_person_id=? AND r.family_id=?`, [person.id, person.family_id]);
  res.json({ ...person, relations, relatedBy });
});

app.post('/api/persons', (req, res) => {
  const fid = getFid(req);
  const { name, alias_name, gender, birth_date, death_date, birth_calendar, death_calendar, living_status, generation, branch, blood_related, note } = req.body;
  if (!name) return res.status(400).json({ error: '姓名不能为空' });
  const ts = now();
  run(`INSERT INTO person(family_id,name,alias_name,gender,birth_date,death_date,birth_calendar,death_calendar,living_status,generation,branch,blood_related,note,created_at,updated_at) VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)`,
    [fid, name, alias_name||null, gender||'unknown', birth_date||null, death_date||null, birth_calendar||'solar', death_calendar||'solar', living_status||'unknown', generation||null, branch||null, blood_related===false||blood_related===0||blood_related==='0'?0:1, note||null, ts, ts]);
  const id = getLastId();
  logOp('create','person',id,{ name, family_id: fid });
  res.json({ id, name, family_id: fid });
});

app.put('/api/persons/:id', (req, res) => {
  const existing = queryOne('SELECT * FROM person WHERE id=?', [req.params.id]);
  if (!existing) return res.status(404).json({ error: '成员不存在' });
  const { name, alias_name, gender, birth_date, death_date, birth_calendar, death_calendar, living_status, generation, branch, blood_related, note } = req.body;
  run(`UPDATE person SET name=?,alias_name=?,gender=?,birth_date=?,death_date=?,birth_calendar=?,death_calendar=?,living_status=?,generation=?,branch=?,blood_related=?,note=?,updated_at=? WHERE id=?`,
    [name||existing.name, alias_name!==undefined?alias_name:existing.alias_name, gender||existing.gender, birth_date!==undefined?birth_date:existing.birth_date, death_date!==undefined?death_date:existing.death_date, birth_calendar!==undefined?birth_calendar:(existing.birth_calendar||'solar'), death_calendar!==undefined?death_calendar:(existing.death_calendar||'solar'), living_status||existing.living_status, generation!==undefined?generation:existing.generation, branch!==undefined?branch:existing.branch, blood_related!==undefined?(blood_related===false||blood_related===0||blood_related==='0'?0:1):existing.blood_related, note!==undefined?note:existing.note, now(), req.params.id]);
  logOp('update','person',req.params.id,{ name });
  res.json({ ok: true });
});

app.delete('/api/persons/:id', (req, res) => {
  const existing = queryOne('SELECT * FROM person WHERE id=?', [req.params.id]);
  if (!existing) return res.status(404).json({ error: '成员不存在' });
  const relCount = queryOne('SELECT COUNT(*) as c FROM relation WHERE from_person_id=? OR to_person_id=?', [req.params.id, req.params.id]).c;
  run('DELETE FROM relation WHERE from_person_id=? OR to_person_id=?', [req.params.id, req.params.id]);
  run('DELETE FROM person WHERE id=?', [req.params.id]);
  logOp('delete','person',req.params.id,{ name: existing.name, affected_relations: relCount });
  res.json({ ok: true, affected_relations: relCount });
});

app.post('/api/persons/:id/avatar', upload.single('avatar'), (req, res) => {
  if (!req.file) return res.status(400).json({ error: '未上传文件' });
  run('UPDATE person SET avatar_path=?,updated_at=? WHERE id=?', [req.file.filename, now(), req.params.id]);
  res.json({ avatar_path: req.file.filename });
});

app.post('/api/persons/batch', (req, res) => {
  const fid = getFid(req);
  const { ids, updates } = req.body;
  if (!ids || !ids.length) return res.status(400).json({ error: '未指定成员' });
  const allowed = ['gender','living_status','branch','blood_related'];
  for (const id of ids) {
    for (const k of allowed) {
      if (updates[k] !== undefined) {
        run(`UPDATE person SET ${k}=?,updated_at=? WHERE id=? AND family_id=?`, [updates[k], now(), id, fid]);
      }
    }
  }
  logOp('batch_update','person',null,{ ids, updates, family_id: fid });
  res.json({ ok: true, count: ids.length });
});

// ===== 关系 API =====
app.get('/api/relations', (req, res) => {
  const fid = getFid(req);
  const { person_id } = req.query;
  if (person_id) {
    return res.json(query(`SELECT r.*,p.name,p.gender,p.living_status,p.avatar_path FROM relation r JOIN person p ON r.to_person_id=p.id WHERE r.from_person_id=? AND r.family_id=?`, [person_id, fid]));
  }
  res.json(query('SELECT * FROM relation WHERE family_id=?', [fid]));
});

app.post('/api/relations', (req, res) => {
  const fid = getFid(req);
  const { from_person_id, to_person_id, relation_type, note } = req.body;
  if (!from_person_id || !to_person_id || !relation_type) return res.status(400).json({ error: '参数不完整' });
  // 验证两人属于同一家族
  const p1 = queryOne('SELECT family_id FROM person WHERE id=?', [from_person_id]);
  const p2 = queryOne('SELECT family_id FROM person WHERE id=?', [to_person_id]);
  if (!p1 || !p2) return res.status(404).json({ error: '成员不存在' });
  if (p1.family_id !== p2.family_id) return res.status(400).json({ error: '不能跨家族建立关系' });
  const actualFid = p1.family_id;
  const existing = queryOne('SELECT id FROM relation WHERE from_person_id=? AND to_person_id=? AND relation_type=?', [from_person_id, to_person_id, relation_type]);
  if (existing) return res.status(409).json({ error: '关系已存在' });
  const ts = now();
  run(`INSERT INTO relation(family_id,from_person_id,to_person_id,relation_type,note,created_at) VALUES(?,?,?,?,?,?)`, [actualFid, from_person_id, to_person_id, relation_type, note||null, ts]);
  const id = getLastId();
  if (relation_type === 'father' || relation_type === 'mother') {
    const rev = queryOne('SELECT id FROM relation WHERE from_person_id=? AND to_person_id=? AND relation_type=?', [to_person_id, from_person_id, 'child']);
    if (!rev) run(`INSERT INTO relation(family_id,from_person_id,to_person_id,relation_type,created_at) VALUES(?,?,?,?,?)`, [actualFid, to_person_id, from_person_id, 'child', ts]);
  }
  if (relation_type === 'spouse') {
    const rev = queryOne('SELECT id FROM relation WHERE from_person_id=? AND to_person_id=? AND relation_type=?', [to_person_id, from_person_id, 'spouse']);
    if (!rev) run(`INSERT INTO relation(family_id,from_person_id,to_person_id,relation_type,created_at) VALUES(?,?,?,?,?)`, [actualFid, to_person_id, from_person_id, 'spouse', ts]);
  }
  logOp('create','relation',id,{ from_person_id, to_person_id, relation_type, family_id: actualFid });
  res.json({ id, ok: true });
});

app.delete('/api/relations/:id', (req, res) => {
  const rel = queryOne('SELECT * FROM relation WHERE id=?', [req.params.id]);
  if (!rel) return res.status(404).json({ error: '关系不存在' });
  run('DELETE FROM relation WHERE id=?', [req.params.id]);
  if (rel.relation_type === 'spouse') {
    run('DELETE FROM relation WHERE from_person_id=? AND to_person_id=? AND relation_type=?', [rel.to_person_id, rel.from_person_id, 'spouse']);
  }
  logOp('delete','relation',rel.id,rel);
  res.json({ ok: true });
});

// ===== 树图 API =====
app.get('/api/tree', (req, res) => {
  const fid = getFid(req);
  const { root_id } = req.query;
  const family = queryOne('SELECT * FROM family WHERE id=?', [fid]);
  const rootId = root_id || (family ? family.root_person_id : null);
  const allPersons = query('SELECT * FROM person WHERE family_id=?', [fid]);
  const allRelations = query('SELECT * FROM relation WHERE family_id=?', [fid]);
  const personMap = {};
  allPersons.forEach(p => { personMap[p.id] = { ...p, childIds: [], spouses: [] }; });
  allRelations.forEach(r => {
    // father/mother: from=父辈, to=子辈 → 父辈的孩子列表加入子辈
    if ((r.relation_type==='father'||r.relation_type==='mother') && personMap[r.from_person_id] && personMap[r.to_person_id]) {
      if (!personMap[r.from_person_id].childIds.includes(r.to_person_id)) personMap[r.from_person_id].childIds.push(r.to_person_id);
    }
    if (r.relation_type==='spouse' && personMap[r.from_person_id]) {
      if (!personMap[r.from_person_id].spouses.includes(r.to_person_id)) personMap[r.from_person_id].spouses.push(r.to_person_id);
    }
  });
  const hasParent = new Set();
  allRelations.forEach(r => { if (r.relation_type==='father'||r.relation_type==='mother') hasParent.add(r.to_person_id); });
  const roots = allPersons.filter(p => !hasParent.has(p.id));
  const effectiveRoot = (rootId && personMap[rootId]) ? parseInt(rootId) : (roots[0]?.id);
  res.json({ root_id: effectiveRoot, persons: personMap, relations: allRelations, family_id: fid });
});

// ===== 统计 API =====
app.get('/api/stats', (req, res) => {
  const fid = getFid(req);
  const total = queryOne('SELECT COUNT(*) as c FROM person WHERE family_id=?', [fid]).c;
  const male = queryOne("SELECT COUNT(*) as c FROM person WHERE gender='male' AND family_id=?", [fid]).c;
  const female = queryOne("SELECT COUNT(*) as c FROM person WHERE gender='female' AND family_id=?", [fid]).c;
  const alive = queryOne("SELECT COUNT(*) as c FROM person WHERE living_status='alive' AND family_id=?", [fid]).c;
  const deceased = queryOne("SELECT COUNT(*) as c FROM person WHERE living_status='deceased' AND family_id=?", [fid]).c;
  const blood = queryOne('SELECT COUNT(*) as c FROM person WHERE blood_related=1 AND family_id=?', [fid]).c;
  const inlaw = queryOne('SELECT COUNT(*) as c FROM person WHERE blood_related=0 AND family_id=?', [fid]).c;
  const generations = query('SELECT generation, COUNT(*) as count FROM person WHERE generation IS NOT NULL AND family_id=? GROUP BY generation ORDER BY generation', [fid]);
  const branches = query("SELECT branch, COUNT(*) as count FROM person WHERE branch IS NOT NULL AND branch!='' AND family_id=? GROUP BY branch", [fid]);
  const incomplete = queryOne("SELECT COUNT(*) as c FROM person WHERE (birth_date IS NULL OR birth_date='' OR gender='unknown' OR living_status='unknown') AND family_id=?", [fid]).c;
  const recentUpdated = query('SELECT id,name,gender,living_status,updated_at FROM person WHERE family_id=? ORDER BY updated_at DESC LIMIT 5', [fid]);
  const recentAdded = query('SELECT id,name,gender,living_status,created_at FROM person WHERE family_id=? ORDER BY id DESC LIMIT 5', [fid]);
  res.json({ total, male, female, alive, deceased, blood, inlaw, generations, branches, incomplete, recentUpdated, recentAdded, family_id: fid });
});

// ===== 家族配置 =====
app.get('/api/config', (req, res) => {
  const fid = getFid(req);
  const fam = queryOne('SELECT * FROM family WHERE id=?', [fid]);
  if (!fam) return res.status(404).json({ error: '家族不存在' });
  res.json({ id: fam.id, family_name: fam.name, ancestral_title: fam.ancestral_title, root_person_id: fam.root_person_id, default_show_inlaws: fam.default_show_inlaws, date_format: fam.date_format });
});

app.put('/api/config', (req, res) => {
  const fid = getFid(req);
  const { family_name, ancestral_title, root_person_id, default_show_inlaws, date_format } = req.body;
  const fam = queryOne('SELECT * FROM family WHERE id=?', [fid]);
  if (!fam) return res.status(404).json({ error: '家族不存在' });
  run(`UPDATE family SET name=?,ancestral_title=?,root_person_id=?,default_show_inlaws=?,date_format=?,updated_at=? WHERE id=?`,
    [family_name||fam.name, ancestral_title!==undefined?ancestral_title:fam.ancestral_title, root_person_id||fam.root_person_id, default_show_inlaws!==undefined?default_show_inlaws:fam.default_show_inlaws, date_format||fam.date_format, now(), fid]);
  res.json({ ok: true });
});

// ===== 导入导出 =====
app.get('/api/export/json', (req, res) => {
  const fid = getFid(req);
  const persons = query('SELECT * FROM person WHERE family_id=?', [fid]);
  const relations = query('SELECT * FROM relation WHERE family_id=?', [fid]);
  const family = queryOne('SELECT * FROM family WHERE id=?', [fid]);
  const data = { version: '1.1', exported_at: new Date().toISOString(), family, persons, relations };
  res.setHeader('Content-Type', 'application/json');
  res.setHeader('Content-Disposition', `attachment; filename="family_backup_${new Date().toISOString().slice(0,10)}.json"`);
  res.json(data);
});

app.get('/api/export/csv', (req, res) => {
  const fid = getFid(req);
  const persons = query('SELECT * FROM person WHERE family_id=?', [fid]);
  const header = 'id,姓名,曾用名,性别,出生日期,出生历法,去世日期,去世历法,健在状态,世代,分支,血亲,备注,创建时间';
  const rows = persons.map(p => [p.id, p.name, p.alias_name||'', p.gender, p.birth_date||'', p.birth_calendar==='lunar'?'农历':'公历', p.death_date||'', p.death_calendar==='lunar'?'农历':'公历', p.living_status, p.generation||'', p.branch||'', p.blood_related?'血亲':'姻亲', (p.note||'').replace(/,/g,'，'), p.created_at].join(','));
  const csv = '\uFEFF' + [header, ...rows].join('\n');
  res.setHeader('Content-Type', 'text/csv; charset=utf-8');
  res.setHeader('Content-Disposition', `attachment; filename="family_members_${new Date().toISOString().slice(0,10)}.csv"`);
  res.send(csv);
});

// ===== 纯文本家谱导出 =====
app.get('/api/export/text', (req, res) => {
  const fid = getFid(req);
  const family = queryOne('SELECT * FROM family WHERE id=?', [fid]);
  if (!family) return res.status(404).json({ error: '家族不存在' });
  const persons = query('SELECT * FROM person WHERE family_id=? ORDER BY generation ASC, blood_related DESC, gender, id ASC', [fid]);
  const relations = query('SELECT * FROM relation WHERE family_id=?', [fid]);

  const personMap = {};
  persons.forEach(p => { personMap[p.id] = p; });

  const fatherOf = {};
  const motherOf = {};
  const spousesOf = {};
  relations.forEach(r => {
    if (r.relation_type === 'father') fatherOf[r.to_person_id] = r.from_person_id;
    if (r.relation_type === 'mother') motherOf[r.to_person_id] = r.from_person_id;
    if (r.relation_type === 'spouse') {
      if (!spousesOf[r.from_person_id]) spousesOf[r.from_person_id] = [];
      spousesOf[r.from_person_id].push(r.to_person_id);
    }
  });
  // 配偶双向
  Object.entries(spousesOf).forEach(([pid, spList]) => {
    spList.forEach(sid => {
      if (!spousesOf[sid]) spousesOf[sid] = [];
      if (!spousesOf[sid].includes(parseInt(pid))) spousesOf[sid].push(parseInt(pid));
    });
  });

  function relationLabel(p) {
    if (p.blood_related !== 0) {
      const fid = fatherOf[p.id];
      if (fid && personMap[fid]) {
        return personMap[fid].name + (p.gender === 'female' ? '的女儿' : '的儿子');
      }
      const mid = motherOf[p.id];
      if (mid && personMap[mid]) {
        return personMap[mid].name + (p.gender === 'female' ? '的女儿' : '的儿子');
      }
      return '始祖';
    } else {
      const spList = spousesOf[p.id] || [];
      if (spList.length > 0 && personMap[spList[0]]) {
        const sp = personMap[spList[0]];
        return sp.name + '的' + (p.gender === 'female' ? '妻子' : '丈夫');
      }
      return '姻亲';
    }
  }

  const genderLabel = g => g === 'male' ? '男' : g === 'female' ? '女' : '未知';
  const livingLabel = s => s === 'alive' ? '健在' : s === 'deceased' ? '已故' : '未知';

  // 统计
  const total = persons.length;
  const male = persons.filter(p => p.gender === 'male').length;
  const female = persons.filter(p => p.gender === 'female').length;
  const alive = persons.filter(p => p.living_status === 'alive').length;
  const deceased = persons.filter(p => p.living_status === 'deceased').length;

  // 按世代分组
  const genGroups = {};
  persons.forEach(p => {
    const g = p.generation || 0;
    if (!genGroups[g]) genGroups[g] = [];
    genGroups[g].push(p);
  });

  const lines = [];
  lines.push(`${family.name}家谱，共 ${total} 人，男 ${male}，女 ${female}，健在 ${alive}，已故 ${deceased}`);

  const sortedGens = Object.keys(genGroups).map(Number).sort((a, b) => a - b);
  sortedGens.forEach(g => {
    const group = genGroups[g];
    const gMale = group.filter(p => p.gender === 'male').length;
    const gFemale = group.filter(p => p.gender === 'female').length;
    const gAlive = group.filter(p => p.living_status === 'alive').length;
    const gDeceased = group.filter(p => p.living_status === 'deceased').length;

    const parts = [g === 0 ? '未知世代' : `${g} 世`, `共 ${group.length} 人`];
    if (gMale > 0) parts.push(`男 ${gMale}`);
    if (gFemale > 0) parts.push(`女 ${gFemale}`);
    if (gAlive > 0) parts.push(`健在 ${gAlive}`);
    if (gDeceased > 0) parts.push(`已故 ${gDeceased}`);
    lines.push(parts.join('，'));

    group.forEach(p => {
      lines.push(`${p.name}(${relationLabel(p)}), ${genderLabel(p.gender)}, ${livingLabel(p.living_status)}`);
    });

    lines.push('');
  });

  const text = '\uFEFF' + lines.join('\n');
  const downloadName = encodeURIComponent(`${family.name}家谱_${new Date().toISOString().slice(0,10)}.txt`);
  res.setHeader('Content-Type', 'text/plain; charset=utf-8');
  res.setHeader('Content-Disposition', `attachment; filename*=UTF-8''${downloadName}`);
  res.send(text);
});

app.post('/api/import/json', (req, res) => {
  const fid = getFid(req);
  const data = req.body;
  if (!data.persons || !data.relations) return res.status(400).json({ error: '格式错误' });
  try {
    // 导入时先清空当前家族的数据
    run('DELETE FROM relation WHERE family_id=?', [fid]);
    run('DELETE FROM person WHERE family_id=?', [fid]);
    for (const p of data.persons) {
      run(`INSERT OR REPLACE INTO person(id,family_id,name,alias_name,gender,birth_date,death_date,birth_calendar,death_calendar,living_status,generation,branch,blood_related,avatar_path,note,created_at,updated_at) VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)`,
        [p.id, fid, p.name, p.alias_name, p.gender, p.birth_date, p.death_date, p.birth_calendar||'solar', p.death_calendar||'solar', p.living_status, p.generation, p.branch, p.blood_related, p.avatar_path, p.note, p.created_at||now(), p.updated_at||now()]);
    }
    for (const r of data.relations) {
      run(`INSERT OR REPLACE INTO relation(id,family_id,from_person_id,to_person_id,relation_type,sort_order,note,created_at) VALUES(?,?,?,?,?,?,?,?)`,
        [r.id, fid, r.from_person_id, r.to_person_id, r.relation_type, r.sort_order||0, r.note, r.created_at||now()]);
    }
    if (data.family) {
      run(`UPDATE family SET name=COALESCE(?,name),ancestral_title=COALESCE(?,ancestral_title),root_person_id=?,updated_at=? WHERE id=?`,
        [data.family.name, data.family.ancestral_title, data.family.root_person_id, now(), fid]);
    }
    logOp('import','system',null,{ persons: data.persons.length, relations: data.relations.length, family_id: fid });
    res.json({ ok: true, persons: data.persons.length, relations: data.relations.length });
  } catch(e) { res.status(500).json({ error: e.message }); }
});

app.get('/api/logs', (req, res) => res.json(query('SELECT * FROM operation_log ORDER BY id DESC LIMIT 100')));

// 启动
init().then(() => {
  app.listen(PORT, () => {
    console.log(`家谱系统运行于 http://localhost:${PORT}`);
  });
}).catch(e => { console.error('数据库初始化失败', e); process.exit(1); });
