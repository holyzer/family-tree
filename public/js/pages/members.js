// 成员列表页
let memberFilters = {};
let memberPage = 1;
const PAGE_SIZE = 30;
let allPersons = [];
let selectedIds = new Set();

async function renderMembers(initFilters = {}) {
  memberFilters = initFilters;
  memberPage = 1;
  selectedIds = new Set();

  const main = document.getElementById('mainContent');
  main.innerHTML = `
    <div class="page-header">
      <span class="page-title">成员管理</span>
      <div class="page-actions">
        <button class="btn" id="batchEditBtn" style="display:none" onclick="openBatchEdit()">批量编辑</button>
        <button class="btn btn-primary" onclick="openAddPerson({}, () => loadMemberList())">
          <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><line x1="12" y1="5" x2="12" y2="19"/><line x1="5" y1="12" x2="19" y2="12"/></svg>
          新增成员
        </button>
      </div>
    </div>
    <div class="page-content">
      <div class="card" style="margin-bottom:14px">
        <div class="filter-bar">
          <div class="search-input">
            <svg class="search-icon" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="11" cy="11" r="8"/><line x1="21" y1="21" x2="16.65" y2="16.65"/></svg>
            <input type="text" class="form-control" id="filterKeyword" placeholder="搜索姓名、备注…" style="padding-left:32px;width:200px" value="${escHtml(memberFilters.keyword||'')}">
          </div>
          <select class="form-control" id="filterGender" style="width:90px">
            <option value="">全部性别</option>
            <option value="male" ${memberFilters.gender==='male'?'selected':''}>男性</option>
            <option value="female" ${memberFilters.gender==='female'?'selected':''}>女性</option>
            <option value="unknown" ${memberFilters.gender==='unknown'?'selected':''}>未知</option>
          </select>
          <select class="form-control" id="filterLiving" style="width:90px">
            <option value="">全部状态</option>
            <option value="alive" ${memberFilters.living_status==='alive'?'selected':''}>健在</option>
            <option value="deceased" ${memberFilters.living_status==='deceased'?'selected':''}>已故</option>
            <option value="unknown" ${memberFilters.living_status==='unknown'?'selected':''}>未知</option>
          </select>
          <select class="form-control" id="filterBlood" style="width:90px">
            <option value="">血亲/姻亲</option>
            <option value="1" ${memberFilters.blood_related==='1'?'selected':''}>血亲</option>
            <option value="0" ${memberFilters.blood_related==='0'?'selected':''}>姻亲</option>
          </select>
          <input type="number" class="form-control" id="filterGen" placeholder="世代" style="width:70px" value="${memberFilters.generation||''}">
          <input type="text" class="form-control" id="filterBranch" placeholder="分支" style="width:90px" value="${escHtml(memberFilters.branch||'')}">
          <label class="checkbox-wrap">
            <input type="checkbox" id="filterIncomplete" ${memberFilters.incomplete==='1'?'checked':''}> 资料不完整
          </label>
          <button class="btn btn-primary btn-sm" onclick="applyMemberFilters()">筛选</button>
          <button class="btn btn-sm" onclick="clearMemberFilters()">重置</button>
          <button class="btn btn-sm" onclick="window.location='/api/export/csv'">导出CSV</button>
        </div>
      </div>
      <div class="card">
        <div id="memberTableWrap" class="table-wrap">
          <div class="loading"><div class="spinner"></div>加载中...</div>
        </div>
        <div id="memberPagination" class="pagination"></div>
      </div>
    </div>`;

  document.getElementById('filterKeyword').addEventListener('keydown', e => { if(e.key==='Enter') applyMemberFilters(); });
  await loadMemberList();
}

async function loadMemberList() {
  try {
    const params = {};
    const keyword = document.getElementById('filterKeyword')?.value.trim();
    const gender = document.getElementById('filterGender')?.value;
    const living = document.getElementById('filterLiving')?.value;
    const blood = document.getElementById('filterBlood')?.value;
    const gen = document.getElementById('filterGen')?.value;
    const branch = document.getElementById('filterBranch')?.value.trim();
    const incomplete = document.getElementById('filterIncomplete')?.checked;
    if (keyword) params.keyword = keyword;
    if (gender) params.gender = gender;
    if (living) params.living_status = living;
    if (blood !== '') params.blood_related = blood;
    if (gen) params.generation = gen;
    if (branch) params.branch = branch;
    if (incomplete) params.incomplete = '1';

    allPersons = await api.getPersons(params);
    renderMemberTable();
  } catch(e) {
    document.getElementById('memberTableWrap').innerHTML = `<p style="color:var(--danger);padding:16px">加载失败</p>`;
  }
}

function renderMemberTable() {
  const total = allPersons.length;
  const totalPages = Math.ceil(total / PAGE_SIZE);
  const start = (memberPage - 1) * PAGE_SIZE;
  const paged = allPersons.slice(start, start + PAGE_SIZE);

  if (!paged.length) {
    document.getElementById('memberTableWrap').innerHTML = `
      <div class="empty-state">
        <svg width="40" height="40" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5"><path d="M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/></svg>
        <p>暂无成员</p>
      </div>`;
    document.getElementById('memberPagination').innerHTML = '';
    return;
  }

  document.getElementById('memberTableWrap').innerHTML = `
    <table>
      <thead>
        <tr>
          <th style="width:36px"><input type="checkbox" id="selectAll" onchange="toggleSelectAll(this.checked)" accent-color="var(--primary)"></th>
          <th>姓名</th>
          <th>性别</th>
          <th>状态</th>
          <th>世代</th>
          <th>分支</th>
          <th>出生</th>
          <th>血亲</th>
          <th style="width:80px">操作</th>
        </tr>
      </thead>
      <tbody>
        ${paged.map(p => `
          <tr>
            <td><input type="checkbox" class="row-check" data-id="${p.id}" ${selectedIds.has(p.id)?'checked':''} onchange="toggleSelect(${p.id},this.checked)"></td>
            <td>
              <div style="display:flex;align-items:center;gap:8px;cursor:pointer" onclick="openPersonDetail(${p.id},{onSave:loadMemberList,onDelete:loadMemberList})">
                ${avatarEl(p)}
                <span style="font-weight:500">${escHtml(p.name)}</span>
                ${incompleteCheck(p)?'<span class="incomplete-dot" title="资料不完整"></span>':''}
              </div>
            </td>
            <td>${genderBadge(p.gender)}</td>
            <td>${livingBadge(p.living_status)}</td>
            <td>${p.generation ? `第${p.generation}世` : '—'}</td>
            <td>${escHtml(p.branch||'—')}</td>
            <td>${formatDate(p.birth_date, p.birth_calendar)||'—'}</td>
            <td>${bloodBadge(p.blood_related)}</td>
            <td>
              <button class="btn-icon" title="编辑" onclick="openEditPerson(${p.id})">
                <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M11 4H4a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-7"/><path d="M18.5 2.5a2.121 2.121 0 0 1 3 3L12 15l-4 1 1-4 9.5-9.5z"/></svg>
              </button>
              <button class="btn-icon" title="删除" onclick="deletePerson(${p.id})" style="color:var(--danger)">
                <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><polyline points="3 6 5 6 21 6"/><path d="M19 6l-1 14H6L5 6"/><path d="M10 11v6M14 11v6"/><path d="M9 6V4h6v2"/></svg>
              </button>
            </td>
          </tr>`).join('')}
      </tbody>
    </table>`;

  // 分页
  const pag = document.getElementById('memberPagination');
  if (totalPages <= 1) { pag.innerHTML = `<span class="page-info">共 ${total} 人</span>`; return; }
  let pagHtml = `<span class="page-info">共 ${total} 人</span>`;
  if (memberPage > 1) pagHtml += `<button class="page-btn" onclick="goPage(${memberPage-1})">上一页</button>`;
  const from = Math.max(1, memberPage - 2), to = Math.min(totalPages, memberPage + 2);
  for (let i = from; i <= to; i++) pagHtml += `<button class="page-btn${i===memberPage?' active':''}" onclick="goPage(${i})">${i}</button>`;
  if (memberPage < totalPages) pagHtml += `<button class="page-btn" onclick="goPage(${memberPage+1})">下一页</button>`;
  pag.innerHTML = pagHtml;

  updateBatchBtn();
}

function goPage(n) { memberPage = n; renderMemberTable(); }

function toggleSelectAll(checked) {
  const start = (memberPage - 1) * PAGE_SIZE;
  const paged = allPersons.slice(start, start + PAGE_SIZE);
  paged.forEach(p => { if(checked) selectedIds.add(p.id); else selectedIds.delete(p.id); });
  document.querySelectorAll('.row-check').forEach(c => c.checked = checked);
  updateBatchBtn();
}

function toggleSelect(id, checked) {
  if(checked) selectedIds.add(id); else selectedIds.delete(id);
  updateBatchBtn();
}

function updateBatchBtn() {
  const btn = document.getElementById('batchEditBtn');
  if (btn) btn.style.display = selectedIds.size > 0 ? 'inline-flex' : 'none';
  if (btn && selectedIds.size > 0) btn.textContent = `批量编辑 (${selectedIds.size})`;
}

function applyMemberFilters() { memberPage = 1; loadMemberList(); }
function clearMemberFilters() {
  ['filterKeyword','filterGen','filterBranch'].forEach(id => { const el = document.getElementById(id); if(el) el.value=''; });
  ['filterGender','filterLiving','filterBlood'].forEach(id => { const el = document.getElementById(id); if(el) el.value=''; });
  const inc = document.getElementById('filterIncomplete'); if(inc) inc.checked=false;
  memberPage = 1; loadMemberList();
}

function openBatchEdit() {
  const ids = [...selectedIds];
  showModal(`批量编辑 ${ids.length} 名成员`,
    `<div class="form-group">
      <label class="form-label">性别（不填则不修改）</label>
      <select class="form-control" id="bGender">
        <option value="">不修改</option>
        <option value="male">男</option>
        <option value="female">女</option>
        <option value="unknown">未知</option>
      </select>
    </div>
    <div class="form-group">
      <label class="form-label">健在状态</label>
      <select class="form-control" id="bLiving">
        <option value="">不修改</option>
        <option value="alive">健在</option>
        <option value="deceased">已故</option>
        <option value="unknown">未知</option>
      </select>
    </div>
    <div class="form-group">
      <label class="form-label">分支</label>
      <input type="text" class="form-control" id="bBranch" placeholder="不填则不修改">
    </div>
    <div class="form-group">
      <label class="form-label">血亲/姻亲</label>
      <select class="form-control" id="bBlood">
        <option value="">不修改</option>
        <option value="1">血亲</option>
        <option value="0">姻亲</option>
      </select>
    </div>`,
    `<button class="btn" onclick="closeModal()">取消</button>
     <button class="btn btn-primary" onclick="submitBatchEdit(${JSON.stringify(ids)})">确认修改</button>`
  );
}

async function submitBatchEdit(ids) {
  const updates = {};
  const g = document.getElementById('bGender').value;
  const l = document.getElementById('bLiving').value;
  const b = document.getElementById('bBranch').value.trim();
  const bl = document.getElementById('bBlood').value;
  if (g) updates.gender = g;
  if (l) updates.living_status = l;
  if (b) updates.branch = b;
  if (bl !== '') updates.blood_related = parseInt(bl);
  if (!Object.keys(updates).length) { toast('没有需要修改的字段', 'warning'); return; }
  try {
    await api.batchUpdatePersons(ids, updates);
    toast(`已修改 ${ids.length} 名成员`, 'success');
    closeModal();
    selectedIds.clear();
    loadMemberList();
  } catch(e) { toast('批量修改失败', 'error'); }
}
