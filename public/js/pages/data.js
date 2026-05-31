// 数据管理页
async function renderDataPage() {
  const main = document.getElementById('mainContent');
  main.innerHTML = `
    <div class="page-header">
      <span class="page-title">数据管理</span>
    </div>
    <div class="page-content">
      <div style="display:grid;grid-template-columns:1fr 1fr;gap:16px">

        <!-- 导出 -->
        <div class="card">
          <div class="section-title">导出备份</div>
          <p style="font-size:13px;color:var(--text2);margin-bottom:14px">将当前所有数据导出为 JSON 完整备份或 CSV 成员表</p>
          <div style="display:flex;flex-direction:column;gap:8px">
            <button class="btn btn-primary" onclick="doExportJson()">
              <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><polyline points="21 15 21 21 3 21 3 15"/><polyline points="17 8 12 3 7 8"/><line x1="12" y1="3" x2="12" y2="15"/></svg>
              导出 JSON 完整备份
            </button>
            <button class="btn" onclick="doExportText()">
              <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><polyline points="14 2 14 8 20 8"/><line x1="16" y1="13" x2="8" y2="13"/><line x1="16" y1="17" x2="8" y2="17"/></svg>
              导出文本家谱
            </button>
            <button class="btn" onclick="window.open('/api/export/csv')">
              <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><polyline points="21 15 21 21 3 21 3 15"/><polyline points="17 8 12 3 7 8"/><line x1="12" y1="3" x2="12" y2="15"/></svg>
              导出 CSV 成员表
            </button>
          </div>
          <p style="font-size:11px;color:var(--text3);margin-top:10px">文件名含当日日期，建议定期备份到安全位置</p>
        </div>

        <!-- 导入 -->
        <div class="card">
          <div class="section-title">导入数据</div>
          <p style="font-size:13px;color:var(--text2);margin-bottom:14px">从 JSON 备份文件恢复数据（<strong style="color:var(--danger)">会覆盖现有全部数据</strong>）</p>
          <div class="upload-area" id="jsonDropArea" onclick="document.getElementById('jsonFileInput').click()">
            <svg width="32" height="32" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" style="opacity:0.4;margin-bottom:8px"><polyline points="21 15 21 21 3 21 3 15"/><polyline points="17 8 12 3 7 8"/><line x1="12" y1="3" x2="12" y2="15"/></svg>
            <p style="font-size:13px;color:var(--text2)">点击或拖拽 JSON 文件到此处</p>
          </div>
          <input type="file" id="jsonFileInput" accept=".json" style="display:none" onchange="handleJsonImport(this.files[0])">
          <p style="font-size:11px;color:var(--text3);margin-top:10px">⚠️ 导入前请确保已导出当前备份</p>
        </div>

        <!-- CSV 导入 -->
        <div class="card">
          <div class="section-title">CSV 导入（批量新增成员）</div>
          <p style="font-size:13px;color:var(--text2);margin-bottom:10px">支持 Excel 整理后的 CSV 格式批量录入成员（不清空现有数据）</p>
          <div class="upload-area" id="csvDropArea" onclick="document.getElementById('csvFileInput').click()">
            <svg width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" style="opacity:0.4;margin-bottom:8px"><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><polyline points="14 2 14 8 20 8"/></svg>
            <p style="font-size:13px;color:var(--text2)">点击选择 CSV 文件</p>
            <p style="font-size:11px;color:var(--text3);margin-top:4px">列：姓名,性别(male/female),出生日期,健在状态(alive/deceased),世代,分支,备注</p>
          </div>
          <input type="file" id="csvFileInput" accept=".csv" style="display:none" onchange="handleCsvImport(this.files[0])">
        </div>

        <!-- 操作日志 -->
        <div class="card">
          <div class="section-title">操作日志（最近 100 条）</div>
          <div id="logList" style="max-height:260px;overflow-y:auto">
            <div class="loading"><div class="spinner"></div></div>
          </div>
        </div>
      </div>
    </div>`;

  // 拖拽支持
  const dropArea = document.getElementById('jsonDropArea');
  dropArea.addEventListener('dragover', e => { e.preventDefault(); dropArea.style.borderColor='var(--primary)'; });
  dropArea.addEventListener('dragleave', () => { dropArea.style.borderColor=''; });
  dropArea.addEventListener('drop', e => {
    e.preventDefault(); dropArea.style.borderColor='';
    const file = e.dataTransfer.files[0];
    if (file) handleJsonImport(file);
  });

  await loadLogs();
}

async function loadLogs() {
  try {
    const logs = await api.getLogs();
    const el = document.getElementById('logList');
    if (!el) return;
    if (!logs.length) { el.innerHTML = '<p style="color:var(--text3);font-size:13px;padding:8px 0">暂无操作记录</p>'; return; }
    const actionLabel = { create:'新增', update:'修改', delete:'删除', batch_update:'批量修改', import:'导入' };
    const typeLabel = { person:'成员', relation:'关系', system:'系统' };
    el.innerHTML = `<table style="width:100%"><tbody>
      ${logs.map(l => {
        let detail = '';
        try { const d = JSON.parse(l.detail||'{}'); detail = d.name || d.persons && `${d.persons}人` || ''; } catch(e) {}
        return `<tr>
          <td style="font-size:11px;color:var(--text3);white-space:nowrap;padding:5px 4px">${l.created_at.slice(5,16)}</td>
          <td style="padding:5px 8px">
            <span class="badge ${l.action==='delete'?'badge-blood':l.action==='create'?'badge-alive':'badge-unknown'}" style="font-size:10px">${actionLabel[l.action]||l.action}</span>
          </td>
          <td style="font-size:12px;color:var(--text2);padding:5px 4px">${typeLabel[l.target_type]||l.target_type||''} ${escHtml(detail)}</td>
        </tr>`;
      }).join('')}
    </tbody></table>`;
  } catch(e) {}
}

function doExportJson() {
  const a = document.createElement('a');
  a.href = '/api/export/json';
  a.click();
  toast('正在导出...', 'success');
}

function doExportText() {
  window.open(appendFid('/api/export/text'));
}

async function handleJsonImport(file) {
  if (!file) return;
  const reader = new FileReader();
  reader.onload = async e => {
    let data;
    try { data = JSON.parse(e.target.result); } catch(err) { toast('JSON 格式错误', 'error'); return; }
    confirm(
      `确定导入此备份？\n文件中包含 ${data.persons?.length||0} 名成员，${data.relations?.length||0} 条关系。\n⚠️ 此操作将覆盖现有全部数据，请确认已备份！`,
      async () => {
        try {
          const res = await api.post('/api/import/json', data);
          toast(`导入成功：${res.persons} 名成员，${res.relations} 条关系`, 'success', 4000);
          await loadLogs();
        } catch(err) { toast('导入失败：' + err.message, 'error'); }
      }, '确认导入', true
    );
  };
  reader.readAsText(file, 'utf-8');
}

async function handleCsvImport(file) {
  if (!file) return;
  const reader = new FileReader();
  reader.onload = async e => {
    const text = e.target.result.replace(/^\uFEFF/, '');
    const lines = text.split('\n').map(l => l.trim()).filter(l => l);
    if (lines.length < 2) { toast('CSV 文件为空或格式错误', 'error'); return; }
    // 检测是否有标题行
    let dataLines = lines;
    if (lines[0].includes('姓名') || lines[0].includes('name')) dataLines = lines.slice(1);
    const persons = [];
    for (const line of dataLines) {
      const cols = line.split(',');
      const name = (cols[0]||'').trim();
      if (!name) continue;
      const gender = (['male','female'].includes(cols[1])) ? cols[1] : (cols[1]==='男'?'male':cols[1]==='女'?'female':'unknown');
      const birth_date = (cols[2]||'').trim();
      const living_status = (['alive','deceased'].includes(cols[3])) ? cols[3] : (cols[3]==='健在'?'alive':cols[3]==='已故'?'deceased':'unknown');
      const generation = cols[4] ? parseInt(cols[4]) || null : null;
      const branch = (cols[5]||'').trim();
      const note = (cols[6]||'').trim();
      persons.push({ name, gender, birth_date, living_status, generation, branch, note });
    }
    if (!persons.length) { toast('未解析到有效成员', 'error'); return; }
    confirm(
      `解析到 ${persons.length} 名成员，确认批量导入？（不会覆盖现有数据，仅新增）`,
      async () => {
        let ok = 0, fail = 0;
        for (const p of persons) {
          try { await api.createPerson(p); ok++; } catch(e) { fail++; }
        }
        toast(`导入完成：${ok} 成功，${fail} 失败`, ok > 0 ? 'success' : 'error', 4000);
        await loadLogs();
      }
    );
  };
  reader.readAsText(file, 'utf-8');
}
