// 可复用组件

// 成员详情抽屉
async function openPersonDetail(id, { onSave, onDelete } = {}) {
  showDrawer('加载中...', '<div class="loading"><div class="spinner"></div>加载中...</div>');
  try {
    const person = await api.getPerson(id);
    renderPersonDetail(person, { onSave, onDelete });
  } catch(e) {
    toast('加载失败', 'error');
  }
}

function renderPersonDetail(person, { onSave, onDelete } = {}) {
  const incomplete = incompleteCheck(person);

  // 关系分组
  const fathers = (person.relations||[]).filter(r => r.relation_type === 'father');
  const mothers = (person.relations||[]).filter(r => r.relation_type === 'mother');
  const spouses = (person.relations||[]).filter(r => r.relation_type === 'spouse');
  const children = (person.relations||[]).filter(r => r.relation_type === 'child');

  function relChips(list, label) {
    if (!list.length) return '';
    return `<div class="relation-section">
      <h4>${label}</h4>
      <div class="relation-chips">
        ${list.map(r => `
          <div class="relation-chip" onclick="openPersonDetail(${r.to_person_id},{onSave:window._detailCbs?.onSave,onDelete:window._detailCbs?.onDelete})">
            <div class="chip-avatar">${r.target_name.slice(0,1)}</div>
            <span>${escHtml(r.target_name)}</span>
            ${genderBadge(r.target_gender)}
          </div>
        `).join('')}
      </div>
    </div>`;
  }

  const body = `
    <div class="person-header">
      ${avatarEl(person, 'lg')}
      <div>
        <div class="person-name">${escHtml(person.name)}${incomplete?'<span class="incomplete-dot" title="资料不完整"></span>':''}</div>
        <div class="person-meta">
          ${person.generation ? `第${person.generation}世 ` : ''}
          ${person.branch ? `${escHtml(person.branch)} ` : ''}
          ${genderBadge(person.gender)} ${livingBadge(person.living_status)} ${bloodBadge(person.blood_related)}
        </div>
      </div>
    </div>
    <ul class="info-list">
      ${person.alias_name ? `<li><span class="label">曾用名</span><span class="value">${escHtml(person.alias_name)}</span></li>` : ''}
      <li><span class="label">出生</span><span class="value">${formatDate(person.birth_date, person.birth_calendar) || '—'}</span></li>
      <li><span class="label">去世</span><span class="value">${formatDate(person.death_date, person.death_calendar) || '—'}</span></li>
      ${person.note ? `<li><span class="label">备注</span><span class="value">${escHtml(person.note)}</span></li>` : ''}
    </ul>
    ${relChips(fathers, '父亲')}
    ${relChips(mothers, '母亲')}
    ${relChips(spouses, '配偶')}
    ${relChips(children, `子女（${children.length}人）`)}
    <div class="quick-actions" style="margin-top:16px">
      <button class="btn btn-sm" onclick="openAddRelationModal(${person.id},'child','male')">+ 儿子</button>
      <button class="btn btn-sm" onclick="openAddRelationModal(${person.id},'child','female')">+ 女儿</button>
      <button class="btn btn-sm" onclick="openAddRelationModal(${person.id},'spouse')">+ 配偶</button>
      <button class="btn btn-sm" onclick="openAddRelationModal(${person.id},'father')">+ 父亲</button>
      <button class="btn btn-sm" onclick="openAddRelationModal(${person.id},'mother')">+ 母亲</button>
    </div>
    <div style="margin-top:12px;font-size:11px;color:var(--text3)">创建：${person.created_at} / 更新：${person.updated_at}</div>
  `;

  const footer = `
    <button class="btn btn-danger btn-sm" onclick="deletePerson(${person.id})">删除</button>
    <button class="btn btn-sm" onclick="openEditPerson(${person.id})">编辑</button>
    <button class="btn btn-primary btn-sm" onclick="closeDrawer()">关闭</button>
  `;

  window._detailCbs = { onSave, onDelete };
  showDrawer(`成员详情 · ${person.name}`, body, footer);
}

// 删除成员
async function deletePerson(id) {
  const person = await api.getPerson(id);
  const relCount = (person.relations||[]).length + (person.relatedBy||[]).length;
  confirm(
    `确定删除「${person.name}」？将同时清除 ${relCount} 条关联关系，此操作不可撤销。`,
    async () => {
      try {
        await api.deletePerson(id);
        toast('成员已删除', 'success');
        closeDrawer();
        if (window._detailCbs?.onDelete) window._detailCbs.onDelete(id);
      } catch(e) { toast('删除失败', 'error'); }
    }, '删除', true
  );
}

// 编辑成员
async function openEditPerson(id) {
  const person = await api.getPerson(id);
  showModal(`编辑 · ${person.name}`,
    memberFormHtml(person),
    `<button class="btn" onclick="closeModal()">取消</button>
     <button class="btn btn-primary" id="savePersonBtn">保存</button>`
  );
  document.getElementById('savePersonBtn').onclick = async () => {
    const data = collectMemberForm();
    if (!data.name) { toast('姓名不能为空', 'error'); return; }
    try {
      await api.updatePerson(id, data);
      toast('保存成功', 'success');
      closeModal();
      openPersonDetail(id, window._detailCbs || {});
      if (window._detailCbs?.onSave) window._detailCbs.onSave();
    } catch(e) { toast('保存失败', 'error'); }
  };
}

// 新增成员
function openAddPerson(defaults = {}, onCreated) {
  showModal('新增成员',
    memberFormHtml(defaults),
    `<button class="btn" onclick="closeModal()">取消</button>
     <button class="btn btn-primary" id="createPersonBtn">创建</button>`
  );
  document.getElementById('createPersonBtn').onclick = async () => {
    const data = collectMemberForm();
    if (!data.name) { toast('姓名不能为空', 'error'); return; }
    try {
      const result = await api.createPerson(data);
      toast('成员已添加', 'success');
      closeModal();
      if (onCreated) onCreated(result);
    } catch(e) { toast('创建失败', 'error'); }
  };
}

// 新增关系（快捷）
async function openAddRelationModal(fromId, type, genderHint) {
  let title = { father:'关联父亲', mother:'关联母亲', spouse:'关联配偶', child:'新增子女' }[type] || '新增关系';
  // 搜索现有成员或新建
  let persons = [];
  try { persons = await api.getPersons(); } catch(e) {}
  const otherPersons = persons.filter(p => p.id !== fromId);

  const searchRows = otherPersons.map(p =>
    `<div class="relation-chip" style="margin:3px;cursor:pointer" onclick="_selectRelPerson(${p.id})">
      ${genderBadge(p.gender)} ${escHtml(p.name)} ${p.generation ? `(第${p.generation}世)` : ''}
    </div>`
  ).join('');

  showModal(title,
    `<div>
      <p style="font-size:13px;color:var(--text2);margin-bottom:10px">从现有成员中选择，或新建成员：</p>
      <div class="search-input" style="margin-bottom:10px">
        <svg class="search-icon" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="11" cy="11" r="8"/><line x1="21" y1="21" x2="16.65" y2="16.65"/></svg>
        <input type="text" class="form-control" id="relSearch" placeholder="搜索成员…" style="padding-left:32px" oninput="filterRelSearch(this.value)">
      </div>
      <div id="relPersonList" style="max-height:200px;overflow-y:auto;display:flex;flex-wrap:wrap;gap:4px">
        ${searchRows || '<p style="color:var(--text3);font-size:13px">暂无成员</p>'}
      </div>
    </div>`,
    `<button class="btn" onclick="closeModal()">取消</button>
     <button class="btn btn-sm" onclick="_createAndRelate(${fromId},'${type}','${genderHint||'unknown'}')">+ 新建成员并关联</button>`
  );

  window._relFromId = fromId;
  window._relType = type;
  window._relGenderHint = genderHint;
  window._allRelPersons = otherPersons;
  // 缓存源成员数据，用于自动识别世代/分支/血亲
  const src = persons.find(p => p.id === fromId);
  window._relSourcePerson = src || null;
}

window.filterRelSearch = function(q) {
  const list = document.getElementById('relPersonList');
  if (!list) return;
  const filtered = window._allRelPersons.filter(p => p.name.includes(q) || (p.alias_name||'').includes(q));
  list.innerHTML = filtered.map(p =>
    `<div class="relation-chip" style="margin:3px;cursor:pointer" onclick="_selectRelPerson(${p.id})">
      ${genderBadge(p.gender)} ${escHtml(p.name)} ${p.generation ? `(第${p.generation}世)` : ''}
    </div>`
  ).join('') || '<p style="color:var(--text3);font-size:13px">无结果</p>';
};

window._selectRelPerson = async function(toId) {
  const fromId = window._relFromId;
  const type = window._relType;
  if (!fromId || !type) return;
  try {
    await api.createRelation({ from_person_id: fromId, to_person_id: toId, relation_type: type });
    toast('关系已添加', 'success');
    closeModal();
    openPersonDetail(fromId, window._detailCbs || {});
  } catch(e) { toast(e.message.includes('已存在') ? '该关系已存在' : '关联失败', 'error'); }
};

window._createAndRelate = function(fromId, type, genderHint) {
  closeModal();
  const src = window._relSourcePerson;
  const defaults = { gender: genderHint || 'unknown' };

  if (src) {
    if (type === 'child') {
      // 子女：世代 = 父母世代 + 1，继承分支和血亲状态
      if (src.generation) defaults.generation = src.generation + 1;
      if (src.branch) defaults.branch = src.branch;
      defaults.blood_related = src.blood_related !== 0 ? 1 : 0;
    } else if (type === 'spouse') {
      // 配偶：世代相同，姻亲
      if (src.generation) defaults.generation = src.generation;
      defaults.blood_related = 0;
    } else if (type === 'father' || type === 'mother') {
      // 父/母：世代 = 子女世代 - 1（不小于 1），继承分支
      if (src.generation && src.generation > 1) defaults.generation = src.generation - 1;
      if (src.branch) defaults.branch = src.branch;
      defaults.blood_related = src.blood_related !== 0 ? 1 : 0;
    }
  }

  openAddPerson(defaults, async (newPerson) => {
    try {
      await api.createRelation({ from_person_id: fromId, to_person_id: newPerson.id, relation_type: type });
      toast('成员创建并关联成功', 'success');
      openPersonDetail(fromId, window._detailCbs || {});
    } catch(e) { toast('关联失败', 'error'); }
  });
};
