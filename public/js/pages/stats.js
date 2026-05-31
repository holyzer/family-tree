// 统计分析页
async function renderStats() {
  const main = document.getElementById('mainContent');
  main.innerHTML = `
    <div class="page-header">
      <span class="page-title">统计分析</span>
    </div>
    <div class="page-content">
      <div id="statsContent"><div class="loading"><div class="spinner"></div>加载中...</div></div>
    </div>`;

  try {
    const stats = await api.getStats();
    const totalSafe = stats.total || 1;

    function pct(n) { return (n / totalSafe * 100).toFixed(1); }

    document.getElementById('statsContent').innerHTML = `
      <!-- 总览卡片 -->
      <div class="stats-grid" style="margin-bottom:20px">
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
        <div class="stat-card" onclick="navigateTo('members',{incomplete:'1'})" style="${stats.incomplete>0?'border-color:var(--warning)':''}">
          <div class="stat-label">资料待补</div>
          <div class="stat-value" style="color:${stats.incomplete>0?'var(--warning)':'var(--text3)'}">${stats.incomplete}</div>
        </div>
      </div>

      <div style="display:grid;grid-template-columns:1fr 1fr;gap:16px">
        <!-- 性别占比 -->
        <div class="card">
          <div class="section-title">性别分布</div>
          <div class="bar-chart">
            <div class="bar-row">
              <span class="bar-label">男性</span>
              <div class="bar-track"><div class="bar-fill" style="width:${pct(stats.male)}%;background:var(--info)"></div></div>
              <span class="bar-count">${stats.male}<span style="color:var(--text3);font-size:11px"> (${pct(stats.male)}%)</span></span>
            </div>
            <div class="bar-row">
              <span class="bar-label">女性</span>
              <div class="bar-track"><div class="bar-fill" style="width:${pct(stats.female)}%;background:#ec4899"></div></div>
              <span class="bar-count">${stats.female}<span style="color:var(--text3);font-size:11px"> (${pct(stats.female)}%)</span></span>
            </div>
          </div>
        </div>

        <!-- 健在状态 -->
        <div class="card">
          <div class="section-title">健在状态</div>
          <div class="bar-chart">
            <div class="bar-row">
              <span class="bar-label">健在</span>
              <div class="bar-track"><div class="bar-fill" style="width:${pct(stats.alive)}%;background:var(--primary)"></div></div>
              <span class="bar-count">${stats.alive}<span style="color:var(--text3);font-size:11px"> (${pct(stats.alive)}%)</span></span>
            </div>
            <div class="bar-row">
              <span class="bar-label">已故</span>
              <div class="bar-track"><div class="bar-fill" style="width:${pct(stats.deceased)}%;background:var(--text3)"></div></div>
              <span class="bar-count">${stats.deceased}<span style="color:var(--text3);font-size:11px"> (${pct(stats.deceased)}%)</span></span>
            </div>
          </div>
        </div>

        <!-- 世代分布 -->
        <div class="card">
          <div class="section-title">世代分布（点击查看成员）</div>
          <div class="bar-chart">
            ${stats.generations.length ? stats.generations.map(g => `
              <div class="bar-row" style="cursor:pointer" onclick="navigateTo('members',{generation:${g.generation}})">
                <span class="bar-label">第${g.generation}世</span>
                <div class="bar-track"><div class="bar-fill" style="width:${pct(g.count)}%"></div></div>
                <span class="bar-count">${g.count}</span>
              </div>`).join('') : '<p style="color:var(--text3);font-size:13px">暂无世代数据</p>'}
          </div>
        </div>

        <!-- 分支分布 -->
        <div class="card">
          <div class="section-title">分支分布</div>
          <div class="bar-chart">
            ${stats.branches.length ? stats.branches.map(b => `
              <div class="bar-row" style="cursor:pointer" onclick="navigateTo('members',{branch:'${escHtml(b.branch)}'})">
                <span class="bar-label" style="width:80px;font-size:11px">${escHtml(b.branch)}</span>
                <div class="bar-track"><div class="bar-fill" style="width:${pct(b.count)}%"></div></div>
                <span class="bar-count">${b.count}</span>
              </div>`).join('') : '<p style="color:var(--text3);font-size:13px">暂无分支数据</p>'}
          </div>
        </div>
      </div>

      <!-- 资料完整度 -->
      <div class="card" style="margin-top:16px">
        <div class="section-title">资料完整度</div>
        <div style="display:flex;align-items:center;gap:12px;margin-bottom:8px">
          <div style="flex:1">
            <div class="completeness-bar" style="height:8px">
              <div class="completeness-fill" style="width:${stats.total>0?Math.round((stats.total-stats.incomplete)/stats.total*100):0}%"></div>
            </div>
          </div>
          <span style="font-size:13px;color:var(--text2)">${stats.total>0?Math.round((stats.total-stats.incomplete)/stats.total*100):0}% 完整</span>
        </div>
        <p style="font-size:12px;color:var(--text3)">共 ${stats.incomplete} 名成员资料不完整（缺少出生日期、性别或健在状态）
          ${stats.incomplete>0?`<a href="javascript:void(0)" onclick="navigateTo('members',{incomplete:'1'})" style="color:var(--primary);margin-left:6px">查看详情</a>`:''}
        </p>
      </div>
    `;
  } catch(e) {
    document.getElementById('statsContent').innerHTML = `<p style="color:var(--danger)">加载失败：${e.message}</p>`;
  }
}
