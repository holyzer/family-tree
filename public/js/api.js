// API 封装 - 自动附带当前家族 ID
const API_BASE = '';

function getFamilyId() {
  return parseInt(localStorage.getItem('familyId')) || 1;
}

function setFamilyId(id) {
  localStorage.setItem('familyId', id);
}

function appendFid(url) {
  const fid = getFamilyId();
  const sep = url.includes('?') ? '&' : '?';
  return url + sep + 'family_id=' + fid;
}

const api = {
  async get(url) {
    const r = await fetch(API_BASE + appendFid(url));
    if (!r.ok) throw new Error(await r.text());
    return r.json();
  },
  async post(url, data) {
    const r = await fetch(API_BASE + appendFid(url), { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(data) });
    if (!r.ok) throw new Error(await r.text());
    return r.json();
  },
  async put(url, data) {
    const r = await fetch(API_BASE + appendFid(url), { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(data) });
    if (!r.ok) throw new Error(await r.text());
    return r.json();
  },
  async delete(url) {
    const r = await fetch(API_BASE + appendFid(url), { method: 'DELETE' });
    if (!r.ok) throw new Error(await r.text());
    return r.json();
  },
  // 家族
  getFamilies() { return this.get('/api/families'); },
  createFamily(name) { return this.post('/api/families', { name }); },
  updateFamily(id, name) { return this.put('/api/families/' + id, { name }); },
  deleteFamily(id) { return this.delete('/api/families/' + id); },
  // 成员
  getPersons(params = {}) { return this.get('/api/persons?' + new URLSearchParams(params)); },
  getPerson(id) { return this.get('/api/persons/' + id); },
  createPerson(data) { return this.post('/api/persons', data); },
  updatePerson(id, data) { return this.put('/api/persons/' + id, data); },
  deletePerson(id) { return this.delete('/api/persons/' + id); },
  batchUpdatePersons(ids, updates) { return this.post('/api/persons/batch', { ids, updates }); },
  // 关系
  getRelations(personId) { return this.get('/api/relations?person_id=' + personId); },
  createRelation(data) { return this.post('/api/relations', data); },
  deleteRelation(id) { return this.delete('/api/relations/' + id); },
  // 树图
  getTree(params = {}) { return this.get('/api/tree?' + new URLSearchParams(params)); },
  // 统计
  getStats() { return this.get('/api/stats'); },
  // 配置
  getConfig() { return this.get('/api/config'); },
  updateConfig(data) { return this.put('/api/config', data); },
  // 日志
  getLogs() { return this.get('/api/logs'); },
};
