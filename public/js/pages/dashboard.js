// 首页仪表盘
async function renderDashboard() {
  const main = document.getElementById('mainContent');
  main.innerHTML = `
    <div class="page-header">
      <span class="page-title">首页概览</span>
      <div class="page-actions">
        <button class="btn btn-primary" onclick="openAddPerson({}, () => renderDashboard())">
          <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><line x1="12" y1="5" x2="12" y2="19"/><line x1="5" y1="12" x2="19" y2="12"/></svg>
          新增成员
        </button>
      </div>
    </div>
    <div class="page-content">
      <div id="dashStats"><div class="loading"><div class="spinner"></div>加载中...</div></div>
    </div>`;

  try {
    const [stats, config] = await Promise.all([api.getStats(), api.getConfig()]);

    // 更新侧边栏标题
    document.getElementById('sidebarTitle').textContent = config.family_name || '家谱系统';
    if (config.ancestral_title) {
      document.querySelector('.sidebar-subtitle') && (document.querySelector('.sidebar-subtitle').textContent = config.ancestral_title);
    }

    const genBars = stats.generations.map(g => {
      const pct = stats.total > 0 ? Math.round(g.count / stats.total * 100) : 0;
      return `<div class="bar-row">
        <span class="bar-label">第${g.generation}世</span>
        <div class="bar-track"><div class="bar-fill" style="width:${pct}%"></div></div>
        <span class="bar-count">${g.count}</span>
      </div>`;
    }).join('');

    const recentHtml = (list, dateKey) => list.map(p => `
      <div style="display:flex;align-items:center;gap:10px;padding:8px 0;border-bottom:1px solid var(--border);cursor:pointer" onclick="openPersonDetail(${p.id},{onSave:()=>renderDashboard(),onDelete:()=>renderDashboard()})">
        ${avatarEl(p)}
        <div style="flex:1">
          <div style="font-weight:500;font-size:13px">${escHtml(p.name)}</div>
          <div style="font-size:11px;color:var(--text3)">${p[dateKey]}</div>
        </div>
        ${genderBadge(p.gender)}
      </div>
    `).join('');

    document.getElementById('dashStats').innerHTML = `
      <div class="stats-grid">
        <div class="stat-card" onclick="navigateTo('members')">
          <div class="stat-label">总人数</div>
          <div class="stat-value">${stats.total}</div>
        </div>
        <div class="stat-card male" onclick="navigateTo('members',{gender:'male'})">
          <div class="stat-label">男性</div>
          <div class="stat-value">${stats.male}</div>
        </div>
        <div class="stat-card female" onclick="navigateTo('members',{gender:'female'})">
          <div class="stat-label">女性</div>
          <div class="stat-value">${stats.female}</div>
        </div>
        <div class="stat-card alive" onclick="navigateTo('members',{living_status:'alive'})">
          <div class="stat-label">健在</div>
          <div class="stat-value">${stats.alive}</div>
        </div>
        <div class="stat-card deceased" onclick="navigateTo('members',{living_status:'deceased'})">
          <div class="stat-label">已故</div>
          <div class="stat-value">${stats.deceased}</div>
        </div>
        <div class="stat-card blood" onclick="navigateTo('members',{blood_related:'1'})">
          <div class="stat-label">血亲</div>
          <div class="stat-value">${stats.blood}</div>
        </div>
        <div class="stat-card inlaw" onclick="navigateTo('members',{blood_related:'0'})">
          <div class="stat-label">姻亲</div>
          <div class="stat-value">${stats.inlaw}</div>
        </div>
        ${stats.incomplete > 0 ? `<div class="stat-card" style="border-color:var(--warning)" onclick="navigateTo('members',{incomplete:'1'})">
          <div class="stat-label">资料待补</div>
          <div class="stat-value" style="color:var(--warning)">${stats.incomplete}</div>
        </div>` : ''}
      </div>

      <div style="display:grid;grid-template-columns:1fr 1fr;gap:16px;margin-top:8px">
        <div class="card">
          <div class="section-title">世代分布</div>
          ${genBars || '<p style="color:var(--text3);font-size:13px">暂无数据</p>'}
        </div>
        <div class="card">
          <div class="section-title">分支分布</div>
          ${stats.branches.length ? stats.branches.map(b => `
            <div class="bar-row">
              <span class="bar-label" style="width:80px">${escHtml(b.branch)}</span>
              <div class="bar-track"><div class="bar-fill" style="width:${stats.total>0?Math.round(b.count/stats.total*100):0}%"></div></div>
              <span class="bar-count">${b.count}</span>
            </div>`).join('') : '<p style="color:var(--text3);font-size:13px">暂无分支数据</p>'}
        </div>
      </div>

      <div style="display:grid;grid-template-columns:1fr 1fr;gap:16px;margin-top:16px">
        <div class="card">
          <div class="section-title">最近添加</div>
          ${stats.recentAdded.length ? recentHtml(stats.recentAdded, 'created_at') : '<p style="color:var(--text3);font-size:13px">暂无</p>'}
        </div>
        <div class="card">
          <div class="section-title">最近修改</div>
          ${stats.recentUpdated.length ? recentHtml(stats.recentUpdated, 'updated_at') : '<p style="color:var(--text3);font-size:13px">暂无</p>'}
        </div>
      </div>

      <div style="margin-top:16px;display:flex;gap:8px;flex-wrap:wrap">
        <button class="btn" onclick="openAddPerson({},()=>renderDashboard())">+ 新增成员</button>
        <button class="btn" onclick="navigateTo('tree')">打开树图</button>
        <button class="btn" onclick="navigateTo('members')">成员列表</button>
        <button class="btn" onclick="window.location='/api/export/json'">导出备份</button>
      </div>
    `;
  } catch(e) {
    document.getElementById('dashStats').innerHTML = `<p style="color:var(--danger)">加载失败：${e.message}</p>`;
  }
}
