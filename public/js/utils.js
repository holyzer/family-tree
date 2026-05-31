// 工具函数
const GENDER_LABEL = { male: '男', female: '女', unknown: '未知' };
const GENDER_BADGE = { male: 'badge-male', female: 'badge-female', unknown: 'badge-unknown' };
const LIVING_LABEL = { alive: '健在', deceased: '已故', unknown: '未知' };
const LIVING_BADGE = { alive: 'badge-alive', deceased: 'badge-deceased', unknown: 'badge-unknown' };

function toast(msg, type = 'default', duration = 2500) {
  const c = document.getElementById('toastContainer');
  const t = document.createElement('div');
  t.className = `toast ${type}`;
  t.textContent = msg;
  c.appendChild(t);
  setTimeout(() => t.remove(), duration);
}

function showModal(title, body, footer = '') {
  document.getElementById('modalTitle').textContent = title;
  document.getElementById('modalBody').innerHTML = body;
  document.getElementById('modalFooter').innerHTML = footer;
  document.getElementById('modalOverlay').classList.add('open');
}

function closeModal() {
  document.getElementById('modalOverlay').classList.remove('open');
}

function showDrawer(title, body, footer = '') {
  document.getElementById('drawerTitle').textContent = title;
  document.getElementById('drawerBody').innerHTML = body;
  document.getElementById('drawerFooter').innerHTML = footer;
  document.getElementById('memberDrawer').classList.add('open');
  document.getElementById('drawerOverlay').classList.add('open');
}

function closeDrawer() {
  document.getElementById('memberDrawer').classList.remove('open');
  document.getElementById('drawerOverlay').classList.remove('open');
}

function avatarEl(person, size = 'sm') {
  const cls = size === 'lg' ? 'person-avatar-lg' : 'avatar';
  const phCls = size === 'lg' ? 'person-avatar-lg-placeholder' : 'avatar-placeholder';
  if (person.avatar_path) return `<img class="${cls}" src="/images/${person.avatar_path}" alt="${person.name}">`;
  return `<div class="${phCls}">${person.name.slice(0,1)}</div>`;
}

function genderBadge(g) {
  return `<span class="badge ${GENDER_BADGE[g] || 'badge-unknown'}">${GENDER_LABEL[g] || '未知'}</span>`;
}

function livingBadge(s) {
  return `<span class="badge ${LIVING_BADGE[s] || 'badge-unknown'}">${LIVING_LABEL[s] || '未知'}</span>`;
}

function bloodBadge(b) {
  return b ? `<span class="badge badge-blood">血亲</span>` : `<span class="badge badge-inlaw">姻亲</span>`;
}

function incompleteCheck(p) {
  return !p.birth_date || p.gender === 'unknown' || p.living_status === 'unknown';
}

function escHtml(str) {
  if (!str) return '';
  return str.replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;');
}

function formatDate(d, cal) {
  if (!d) return '';
  const s = d.length === 4 ? d + '年' : d;
  if (cal === 'lunar') return '🌙 ' + s + '（农历）';
  return s;
}

function confirm(msg, onOk, okLabel = '确认', danger = false) {
  showModal('确认操作',
    `<p style="color:var(--text2)">${escHtml(msg)}</p>`,
    `<button class="btn" onclick="closeModal()">取消</button>
     <button class="btn ${danger ? 'btn-danger' : 'btn-primary'}" id="confirmOk">${escHtml(okLabel)}</button>`
  );
  document.getElementById('confirmOk').onclick = () => { closeModal(); onOk(); };
}

// 成员表单 HTML
function memberFormHtml(person = {}) {
  return `
  <div class="form-row">
    <div class="form-group">
      <label class="form-label required">姓名</label>
      <input type="text" class="form-control" id="fName" value="${escHtml(person.name||'')}">
    </div>
    <div class="form-group">
      <label class="form-label">曾用名/字辈</label>
      <input type="text" class="form-control" id="fAlias" value="${escHtml(person.alias_name||'')}">
    </div>
  </div>
  <div class="form-row">
    <div class="form-group">
      <label class="form-label required">性别</label>
      <select class="form-control" id="fGender">
        <option value="male" ${person.gender==='male'?'selected':''}>男</option>
        <option value="female" ${person.gender==='female'?'selected':''}>女</option>
        <option value="unknown" ${!person.gender||person.gender==='unknown'?'selected':''}>未知</option>
      </select>
    </div>
    <div class="form-group">
      <label class="form-label required">健在状态</label>
      <select class="form-control" id="fLiving">
        <option value="alive" ${person.living_status==='alive'?'selected':''}>健在</option>
        <option value="deceased" ${person.living_status==='deceased'?'selected':''}>已故</option>
        <option value="unknown" ${!person.living_status||person.living_status==='unknown'?'selected':''}>未知</option>
      </select>
    </div>
  </div>
  <div class="form-row">
    <div class="form-group">
      <label class="form-label">出生日期</label>
      <div style="display:flex;gap:8px">
        <input type="text" class="form-control" id="fBirth" placeholder="如 1950 或 1950-01-01" value="${escHtml(person.birth_date||'')}" style="flex:1">
        <select class="form-control" id="fBirthCal" style="width:80px">
          <option value="solar" ${(!person.birth_calendar||person.birth_calendar==='solar')?'selected':''}>公历</option>
          <option value="lunar" ${person.birth_calendar==='lunar'?'selected':''}>农历</option>
        </select>
      </div>
    </div>
    <div class="form-group">
      <label class="form-label">去世日期</label>
      <div style="display:flex;gap:8px">
        <input type="text" class="form-control" id="fDeath" placeholder="如 2020 或 2020-06-15" value="${escHtml(person.death_date||'')}" style="flex:1">
        <select class="form-control" id="fDeathCal" style="width:80px">
          <option value="solar" ${(!person.death_calendar||person.death_calendar==='solar')?'selected':''}>公历</option>
          <option value="lunar" ${person.death_calendar==='lunar'?'selected':''}>农历</option>
        </select>
      </div>
    </div>
  </div>
  <div class="form-row">
    <div class="form-group">
      <label class="form-label">世代</label>
      <input type="number" class="form-control" id="fGen" min="1" placeholder="第几世" value="${person.generation||''}">
    </div>
    <div class="form-group">
      <label class="form-label">分支/支系</label>
      <input type="text" class="form-control" id="fBranch" placeholder="如 长房" value="${escHtml(person.branch||'')}">
    </div>
  </div>
  <div class="form-group">
    <label class="form-label">血亲/姻亲</label>
    <select class="form-control" id="fBlood">
      <option value="1" ${person.blood_related!==0?'selected':''}>血亲</option>
      <option value="0" ${person.blood_related===0?'selected':''}>姻亲</option>
    </select>
  </div>
  <div class="form-group">
    <label class="form-label">备注</label>
    <textarea class="form-control" id="fNote" rows="3">${escHtml(person.note||'')}</textarea>
  </div>`;
}

function collectMemberForm() {
  return {
    name: document.getElementById('fName').value.trim(),
    alias_name: document.getElementById('fAlias').value.trim(),
    gender: document.getElementById('fGender').value,
    living_status: document.getElementById('fLiving').value,
    birth_date: document.getElementById('fBirth').value.trim(),
    birth_calendar: document.getElementById('fBirthCal').value,
    death_date: document.getElementById('fDeath').value.trim(),
    death_calendar: document.getElementById('fDeathCal').value,
    generation: document.getElementById('fGen').value ? parseInt(document.getElementById('fGen').value) : null,
    branch: document.getElementById('fBranch').value.trim(),
    blood_related: parseInt(document.getElementById('fBlood').value),
    note: document.getElementById('fNote').value.trim(),
  };
}
