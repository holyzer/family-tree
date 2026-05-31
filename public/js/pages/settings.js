// 系统设置页
async function renderSettings() {
  const main = document.getElementById('mainContent');
  main.innerHTML = `
    <div class="page-header">
      <span class="page-title">系统设置</span>
    </div>
    <div class="page-content">
      <div id="settingsContent"><div class="loading"><div class="spinner"></div>加载中...</div></div>
    </div>`;

  try {
    const [config, persons] = await Promise.all([api.getConfig(), api.getPersons()]);
    const personOptions = persons.map(p => `<option value="${p.id}" ${config.root_person_id==p.id?'selected':''}>${escHtml(p.name)}${p.generation?` (第${p.generation}世)`:''}</option>`).join('');

    document.getElementById('settingsContent').innerHTML = `
      <div class="card" style="max-width:560px">
        <div class="section-title" style="margin-bottom:16px">家族基础信息</div>
        <div class="form-group">
          <label class="form-label">家族名称</label>
          <input type="text" class="form-control" id="cfgName" value="${escHtml(config.family_name||'')}">
        </div>
        <div class="form-group">
          <label class="form-label">堂号/谱名</label>
          <input type="text" class="form-control" id="cfgTitle" value="${escHtml(config.ancestral_title||'')}">
        </div>
        <div class="form-group">
          <label class="form-label">默认根节点</label>
          <select class="form-control" id="cfgRoot">
            <option value="">自动（无父母关系的最早成员）</option>
            ${personOptions}
          </select>
        </div>
        <hr style="border:none;border-top:1px solid var(--border);margin:16px 0">
        <div class="section-title" style="margin-bottom:16px">显示规则</div>
        <div class="form-group">
          <label class="form-label">树图默认是否显示姻亲</label>
          <select class="form-control" id="cfgInlaws">
            <option value="1" ${config.default_show_inlaws?'selected':''}>显示</option>
            <option value="0" ${!config.default_show_inlaws?'selected':''}>隐藏</option>
          </select>
        </div>
        <div class="form-group">
          <label class="form-label">日期格式</label>
          <select class="form-control" id="cfgDateFmt">
            <option value="YYYY-MM-DD" ${config.date_format==='YYYY-MM-DD'?'selected':''}>YYYY-MM-DD</option>
            <option value="YYYY年MM月DD日" ${config.date_format==='YYYY年MM月DD日'?'selected':''}>YYYY年MM月DD日</option>
          </select>
        </div>
        <div style="margin-top:16px">
          <button class="btn btn-primary" onclick="saveSettings()">保存设置</button>
        </div>
      </div>

      <div class="card" style="max-width:560px;margin-top:16px">
        <div class="section-title" style="margin-bottom:12px;color:var(--danger)">危险操作</div>
        <p style="font-size:13px;color:var(--text2);margin-bottom:12px">清空所有数据，操作不可撤销，请先导出备份。</p>
        <button class="btn btn-danger btn-sm" onclick="clearAllData()">清空所有数据</button>
      </div>
    `;
  } catch(e) {
    document.getElementById('settingsContent').innerHTML = `<p style="color:var(--danger)">加载失败</p>`;
  }
}

async function saveSettings() {
  const family_name = document.getElementById('cfgName').value.trim();
  const ancestral_title = document.getElementById('cfgTitle').value.trim();
  const root_person_id = document.getElementById('cfgRoot').value || null;
  const default_show_inlaws = parseInt(document.getElementById('cfgInlaws').value);
  const date_format = document.getElementById('cfgDateFmt').value;
  try {
    await api.updateConfig({ family_name, ancestral_title, root_person_id, default_show_inlaws, date_format });
    toast('设置已保存', 'success');
    document.getElementById('sidebarTitle').textContent = family_name || '家谱系统';
  } catch(e) {
    toast('保存失败', 'error');
  }
}

async function clearAllData() {
  confirm(
    '⚠️ 此操作将清空全部成员和关系数据，且不可恢复！请确认已导出备份。',
    async () => {
      try {
        await api.post('/api/import/json', { persons: [], relations: [] });
        toast('数据已清空', 'success');
        renderDashboard();
      } catch(e) { toast('操作失败', 'error'); }
    }, '确认清空', true
  );
}
