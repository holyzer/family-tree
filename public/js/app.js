// 主应用路由
document.addEventListener('DOMContentLoaded', () => {
  initFamilySwitcher();

  // 导航
  document.querySelectorAll('.nav-item').forEach(el => {
    el.addEventListener('click', () => {
      const page = el.dataset.page;
      if (page) navigateTo(page);
    });
  });

  // 关闭抽屉
  document.getElementById('closeDrawer').addEventListener('click', closeDrawer);
  document.getElementById('drawerOverlay').addEventListener('click', closeDrawer);

  // 关闭 Modal
  document.getElementById('closeModal').addEventListener('click', closeModal);
  document.getElementById('modalOverlay').addEventListener('click', e => {
    if (e.target === document.getElementById('modalOverlay')) closeModal();
  });

  // 初始页面
  navigateTo('dashboard');
});

function navigateTo(page, params = {}) {
  document.querySelectorAll('.nav-item').forEach(el => {
    el.classList.toggle('active', el.dataset.page === page);
  });
  const main = document.getElementById('mainContent');
  main.style.display = '';
  main.style.flexDirection = '';

  switch(page) {
    case 'dashboard': renderDashboard(); break;
    case 'members': renderMembers(params); break;
    case 'tree': treeViewMode='tree'; renderTreePage(); break;
    case 'stats': renderStats(); break;
    case 'data': renderDataPage(); break;
    case 'settings': renderSettings(); break;
    default: renderDashboard();
  }
}

// ===== 家族切换器 =====
let currentFamilies = [];

async function initFamilySwitcher() {
  const sel = document.getElementById('familySwitcher');
  document.getElementById('btnFamAdd').addEventListener('click', () => showFamilyModal());
  document.getElementById('btnFamEdit').addEventListener('click', () => showFamilyModal(true));

  await refreshFamilyList();
  sel.addEventListener('change', () => {
    const newId = parseInt(sel.value);
    if (newId !== getFamilyId()) {
      setFamilyId(newId);
      navigateTo('dashboard');
    }
  });
}

async function refreshFamilyList() {
  const families = await api.getFamilies();
  currentFamilies = families;
  const sel = document.getElementById('familySwitcher');
  const currentId = getFamilyId();
  sel.innerHTML = families.map(f =>
    `<option value="${f.id}" ${f.id === currentId ? 'selected' : ''}>${escHtml(f.name)}</option>`
  ).join('');
}

function showFamilyModal(manageAll = false) {
  document.getElementById('modalTitle').textContent = manageAll ? '管理家族' : '添加家族';
  const body = document.getElementById('modalBody');
  const footer = document.getElementById('modalFooter');

  if (manageAll) {
    // 管理全部家族
    body.innerHTML = currentFamilies.map(f => `
      <div style="display:flex;align-items:center;justify-content:space-between;padding:8px 0;border-bottom:1px solid var(--border)">
        <span>${escHtml(f.name)}</span>
        <div style="display:flex;gap:6px">
          <button class="btn btn-sm btn-outline" onclick="event.stopPropagation();renameFamily(${f.id},'${escHtml(f.name)}')">改名</button>
          ${f.id !== 1 ? `<button class="btn btn-sm btn-danger" onclick="event.stopPropagation();deleteFamilyConfirm(${f.id},'${escHtml(f.name)}')">删除</button>` : `<span style="font-size:11px;color:var(--text3)">默认</span>`}
        </div>
      </div>
    `).join('');

    footer.innerHTML = `
      <button class="btn btn-outline" onclick="closeModal()">关闭</button>
      <button class="btn btn-primary" id="btnNewFam">➕ 添加家族</button>
    `;
    // 等 DOM 渲染后再绑定
    setTimeout(() => {
      const btn = document.getElementById('btnNewFam');
      if (btn) btn.addEventListener('click', () => showFamilyModal(false));
    }, 50);
  } else {
    // 添加/改名表单
    body.innerHTML = `
      <div class="form-group">
        <label class="form-label">家族名称</label>
        <input type="text" class="form-control" id="fFamilyName" placeholder="如：张氏家族">
      </div>
    `;
    footer.innerHTML = `
      <button class="btn btn-outline" onclick="closeModal()">取消</button>
      <button class="btn btn-primary" onclick="submitFamily()">保存</button>
    `;
  }

  document.getElementById('modalOverlay').style.display = 'flex';
}

async function submitFamily() {
  const name = document.getElementById('fFamilyName').value.trim();
  if (!name) return showToast('请输入家族名称', 'error');
  try {
    const r = await api.createFamily(name);
    if (r.err) return showToast(r.err, 'error');
    showToast('家族已创建', 'success');
    closeModal();
    // 切换到新家族
    setFamilyId(r.id);
    await refreshFamilyList();
    document.getElementById('familySwitcher').value = r.id;
    navigateTo('dashboard');
  } catch(e) {
    showToast('创建失败: ' + e.message, 'error');
  }
}

async function renameFamily(id, oldName) {
  const newName = prompt('新名称：', oldName);
  if (!newName || newName === oldName) return;
  try {
    await api.updateFamily(id, newName);
    showToast('已改名', 'success');
    await refreshFamilyList();
    document.getElementById('familySwitcher').value = getFamilyId();
  } catch(e) {
    showToast('改名失败: ' + e.message, 'error');
  }
}

async function deleteFamilyConfirm(id, name) {
  if (!confirm(`确定删除家族「${name}」？\n\n只有该家族下没有成员时才能删除。`)) return;
  try {
    await api.deleteFamily(id);
    showToast('已删除', 'success');
    if (getFamilyId() === id) {
      setFamilyId(1);
      document.getElementById('familySwitcher').value = 1;
    }
    closeModal();
    await refreshFamilyList();
    document.getElementById('familySwitcher').value = getFamilyId();
    navigateTo('dashboard');
  } catch(e) {
    showToast(e.message, 'error');
  }
}
