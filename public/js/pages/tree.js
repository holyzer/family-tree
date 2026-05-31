// 家谱树图页
let treeData = null;
let treeScale = 1;
let treeOffsetX = 40;
let treeOffsetY = 30;
let isDragging = false;
let startDragX, startDragY, startOX, startOY;
let selectedNodeId = null;
let treeShowInlaws = true;
let treeViewMode = 'tree';
let treeOrient = 'vertical'; // vertical=从上往下（竖排），horizontal=从左往右（横排）

// ============================================================
// 布局常量
// ============================================================
// 卡片尺寸（竖向卡片：图标在上，名字在下）
const CARD_W = 56;   // 单张卡片宽
const CARD_H = 74;   // 单张卡片高

// 间距
const SPOUSE_GAP = 6;   // 夫妻之间的间距
const SIB_GAP    = 28;  // 兄弟单元之间的间距
const LEVEL_GAP  = 60;  // 上下两代之间的间距

// ============================================================
// 页面渲染
// ============================================================
async function renderTreePage() {
  const main = document.getElementById('mainContent');
  if (!main) return;
  main.innerHTML = `
    <div class="tree-toolbar">
      <div class="tabs" style="margin:0;border:none">
        <div class="tab ${treeViewMode==='tree'?'active':''}" onclick="switchTreeView('tree')">树形图</div>
        <div class="tab ${treeViewMode==='generation'?'active':''}" onclick="switchTreeView('generation')">世代视图</div>
        <div class="tab ${treeViewMode==='branch'?'active':''}" onclick="switchTreeView('branch')">分支视图</div>
      </div>
      <div style="flex:1"></div>
      <label class="checkbox-wrap" style="font-size:13px">
        <input type="checkbox" id="showInlaws" ${treeShowInlaws?'checked':''} onchange="treeToggleInlaws(this.checked)"> 显示姻亲
      </label>
      <select class="form-control" id="treeOrientSel" style="width:90px;font-size:13px" onchange="treeSetOrient(this.value)">
        <option value="vertical"   ${treeOrient==='vertical'  ?'selected':''}>竖排</option>
        <option value="horizontal" ${treeOrient==='horizontal'?'selected':''}>横排</option>
      </select>
      <button class="btn btn-primary btn-sm" onclick="treeAddPerson()">+ 新增成员</button>
    </div>
    <div id="treeViewArea" style="flex:1;overflow:hidden;position:relative;background:var(--bg)"></div>
  `;
  main.style.display = 'flex';
  main.style.flexDirection = 'column';
  await loadTreeData();
}

function switchTreeView(mode) { treeViewMode = mode; renderTreePage(); }
function treeToggleInlaws(v) { treeShowInlaws = v; loadTreeData(); }
function treeSetOrient(v) { treeOrient = v; loadTreeData(); }

// 从树形图工具栏新增成员：若已选中节点，自动预填世代+1和分支
function treeAddPerson() {
  const defaults = {};
  if (selectedNodeId && treeData) {
    const src = treeData.persons[selectedNodeId];
    if (src) {
      if (src.generation) defaults.generation = src.generation + 1;
      if (src.branch)     defaults.branch     = src.branch;
      defaults.blood_related = src.blood_related !== 0 ? 1 : 0;
    }
  }
  openAddPerson(defaults, () => loadTreeData());
}

async function loadTreeData() {
  const area = document.getElementById('treeViewArea');
  if (!area) return;
  area.innerHTML = '<div class="loading"><div class="spinner"></div>加载树图中...</div>';
  try {
    const data = await api.getTree({ show_inlaws: treeShowInlaws ? '1' : '0' });
    treeData = data;
    const persons   = Object.values(data.persons || {});
    const relations = data.relations || [];
    if (treeViewMode === 'generation') {
      renderGenerationView(persons, area);
    } else if (treeViewMode === 'branch') {
      renderBranchView(persons, area);
    } else {
      renderTreeView(persons, relations, data.root_id, area);
    }
  } catch(e) {
    area.innerHTML = `<div style="padding:24px;color:var(--danger)">加载失败：${e.message}</div>`;
  }
}

// ============================================================
// 核心树形图渲染
// ============================================================
function renderTreeView(persons, relations, rootId, container) {

  /* ---- 1. 建图 ---- */
  const pm = {};  // id → person+childIds+spouseIds
  persons.forEach(p => { pm[p.id] = { ...p, childIds: [], spouseIds: [] }; });

  relations.forEach(r => {
    const f = pm[r.from_person_id], t = pm[r.to_person_id];
    if (!f || !t) return;
    if (r.relation_type === 'father' || r.relation_type === 'mother') {
      // from=父/母  to=子
      if (!f.childIds.includes(r.to_person_id)) f.childIds.push(r.to_person_id);
    }
    if (r.relation_type === 'spouse') {
      if (!f.spouseIds.includes(r.to_person_id)) f.spouseIds.push(r.to_person_id);
    }
  });

  // 找根节点
  const hasParent = new Set();
  relations.forEach(r => {
    if (r.relation_type === 'father' || r.relation_type === 'mother') hasParent.add(r.to_person_id);
  });
  const noParentPersons = persons.filter(p => !hasParent.has(p.id));
  let root = (rootId && pm[rootId]) ? pm[rootId]
           : (noParentPersons.length ? pm[noParentPersons[0].id]
           : (persons.length ? pm[persons[0].id] : null));
  if (!root) { container.innerHTML = '<div class="empty-state"><p>暂无数据，请先添加成员</p></div>'; return; }

  /* ---- 2. 构建家庭单元 ----
   * 一个"家庭单元"= 主角(通常是血亲) + 他/她的配偶
   * unitKey: 主角 id (number)
   * unit: { key, primaryId, members:number[], childUnitKeys:number[] }
   */
  const unitByPid = {};   // personId → unitKey(number)
  const units = {};       // unitKey → unit
  const visited = new Set();

  function makeUnit(pid) {
    if (unitByPid[pid] !== undefined) return unitByPid[pid];
    if (visited.has(pid)) return null;
    visited.add(pid);

    const p = pm[pid];
    if (!p) return null;

    const key = pid;  // unitKey = primaryId
    const unit = { key, primaryId: pid, members: [pid], childUnitKeys: [] };
    unitByPid[pid] = key;

    // 把配偶加入同一单元
    p.spouseIds.forEach(sid => {
      if (unitByPid[sid] === undefined && !visited.has(sid)) {
        unit.members.push(sid);
        unitByPid[sid] = key;
        visited.add(sid);
      }
    });

    units[key] = unit;

    // 收集子代单元
    const childKeys = new Set();
    unit.members.forEach(mid => {
      (pm[mid]?.childIds || []).forEach(cid => {
        const ck = makeUnit(cid);
        if (ck !== null) childKeys.add(ck);
      });
    });
    unit.childUnitKeys = [...childKeys];

    return key;
  }

  makeUnit(root.id);
  // 处理孤立节点
  persons.forEach(p => { if (unitByPid[p.id] === undefined) makeUnit(p.id); });

  const rootUnitKey = unitByPid[root.id];
  if (rootUnitKey === undefined) {
    container.innerHTML = '<div class="empty-state"><p>树图构建失败</p></div>';
    return;
  }

  /* ---- 3. 递归布局（Reingold–Tilford 简化版） ----
   *
   * vertical  (竖排，从上往下)：
   *   夫妻 LEFT-RIGHT 并排  → unit宽 = CARD_W×N + SPOUSE_GAP×(N-1)，高=CARD_H
   *   子代摆在下方
   *
   * horizontal (横排，从左往右)：
   *   夫妻 TOP-BOTTOM 叠放  → unit宽 = CARD_W，高 = CARD_H×N + SPOUSE_GAP×(N-1)
   *   子代摆在右方
   */
  const isVertical = (treeOrient === 'vertical');

  function unitDim(key) {
    // 单元自身的宽高（不含子代）
    const u = units[key];
    if (!u) return { w: CARD_W, h: CARD_H };
    const n = u.members.length;
    if (isVertical) {
      return { w: n * CARD_W + (n-1) * SPOUSE_GAP, h: CARD_H };
    } else {
      return { w: CARD_W, h: n * CARD_H + (n-1) * SPOUSE_GAP };
    }
  }

  // 子树占用空间（沿"次轴"方向）
  // 次轴：vertical → X轴；horizontal → Y轴
  const subtreeSizeCache = {};
  function subtreeSpan(key, depth = 0) {
    if (subtreeSizeCache[key] !== undefined) return subtreeSizeCache[key];
    if (depth > 30) return isVertical ? unitDim(key).w : unitDim(key).h;

    const u = units[key];
    if (!u) return isVertical ? CARD_W : CARD_H;

    const self = unitDim(key);
    const selfSpan = isVertical ? self.w : self.h;

    if (!u.childUnitKeys.length) {
      subtreeSizeCache[key] = selfSpan;
      return selfSpan;
    }

    const childTotal = u.childUnitKeys.reduce((s, ck) => s + subtreeSpan(ck, depth+1), 0)
                     + SIB_GAP * (u.childUnitKeys.length - 1);

    const span = Math.max(selfSpan, childTotal);
    subtreeSizeCache[key] = span;
    return span;
  }

  // 递归定位
  const layoutVisited = new Set();
  function layout(key, mainAxisPos, crossAxisPos) {
    if (layoutVisited.has(key)) return;
    layoutVisited.add(key);

    const u = units[key];
    if (!u) return;

    if (isVertical) {
      // mainAxis=Y（从上往下），crossAxis=X（从左往右）
      const span = subtreeSpan(key);
      const selfW = unitDim(key).w;
      u.x = crossAxisPos + (span - selfW) / 2;
      u.y = mainAxisPos;
    } else {
      // mainAxis=X（从左往右），crossAxis=Y（从上往下）
      const span = subtreeSpan(key);
      const selfH = unitDim(key).h;
      u.x = mainAxisPos;
      u.y = crossAxisPos + (span - selfH) / 2;
    }

    if (!u.childUnitKeys.length) return;

    const dim = unitDim(key);
    // 子代起始主轴位置
    const childMainStart = isVertical
      ? u.y + dim.h + LEVEL_GAP
      : u.x + dim.w + LEVEL_GAP;

    // 子代次轴起始（居中对齐）
    const totalChildSpan = u.childUnitKeys.reduce((s, ck) => s + subtreeSpan(ck), 0)
                         + SIB_GAP * (u.childUnitKeys.length - 1);
    const parentCenter = isVertical
      ? u.x + dim.w / 2
      : u.y + dim.h / 2;

    let cur = isVertical
      ? parentCenter - totalChildSpan / 2
      : parentCenter - totalChildSpan / 2;

    u.childUnitKeys.forEach(ck => {
      const span = subtreeSpan(ck);
      if (isVertical) {
        layout(ck, childMainStart, cur);
      } else {
        layout(ck, childMainStart, cur);
      }
      cur += span + SIB_GAP;
    });
  }

  layout(rootUnitKey, 0, 0);

  /* ---- 4. 计算画布边界 ---- */
  let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
  Object.values(units).forEach(u => {
    if (u.x === undefined) return;
    const dim = unitDim(u.key);
    minX = Math.min(minX, u.x);
    minY = Math.min(minY, u.y);
    maxX = Math.max(maxX, u.x + dim.w);
    maxY = Math.max(maxY, u.y + dim.h);
  });

  if (!isFinite(minX)) {
    container.innerHTML = '<div class="empty-state"><p>布局计算失败，请检查数据</p></div>';
    return;
  }

  const PAD = 60;
  minX -= PAD; minY -= PAD; maxX += PAD; maxY += PAD;
  const canvasW = maxX - minX;
  const canvasH = maxY - minY;

  /* ---- 5. SVG 连线（直角折线） ---- */
  let svgPaths = '';

  Object.values(units).forEach(u => {
    if (!u.childUnitKeys.length) return;
    const dim = unitDim(u.key);

    // 父单元连线起点（单元中心底部 or 右侧中心）
    const px = (u.x - minX) + dim.w / 2;
    const py = (u.y - minY) + dim.h;
    const pRight = (u.x - minX) + dim.w;
    const pMidY  = (u.y - minY) + dim.h / 2;

    if (isVertical) {
      // 从父底部中心画竖线到中间水平线，再分叉到每个子顶部中心
      const midY = py + LEVEL_GAP / 2;

      if (u.childUnitKeys.length === 1) {
        // 单子：直线
        const cu = units[u.childUnitKeys[0]];
        if (!cu) return;
        const cdim = unitDim(cu.key);
        const cx = (cu.x - minX) + cdim.w / 2;
        const cy = cu.y - minY;
        svgPaths += `<path d="M${px},${py} L${px},${midY} L${cx},${midY} L${cx},${cy}"/>`;
      } else {
        // 多子：T形连线
        // 先画从父底部到中间横线的竖段
        svgPaths += `<path d="M${px},${py} L${px},${midY}"/>`;

        // 找最左最右子的中心X
        const childCXs = u.childUnitKeys.map(ck => {
          const cu = units[ck]; if (!cu) return px;
          return (cu.x - minX) + unitDim(cu.key).w / 2;
        });
        const leftX  = Math.min(...childCXs);
        const rightX = Math.max(...childCXs);

        // 横线
        svgPaths += `<path d="M${leftX},${midY} L${rightX},${midY}"/>`;

        // 从横线到每个子顶部
        u.childUnitKeys.forEach(ck => {
          const cu = units[ck]; if (!cu) return;
          const cdim = unitDim(cu.key);
          const cx = (cu.x - minX) + cdim.w / 2;
          const cy = cu.y - minY;
          svgPaths += `<path d="M${cx},${midY} L${cx},${cy}"/>`;
        });
      }
    } else {
      // 横排：从父右侧中心画横线到中间竖线，再分叉到每个子左侧中心
      const midX = pRight + LEVEL_GAP / 2;

      if (u.childUnitKeys.length === 1) {
        const cu = units[u.childUnitKeys[0]];
        if (!cu) return;
        const cdim = unitDim(cu.key);
        const cx2 = cu.x - minX;
        const cy2 = (cu.y - minY) + cdim.h / 2;
        svgPaths += `<path d="M${pRight},${pMidY} L${midX},${pMidY} L${midX},${cy2} L${cx2},${cy2}"/>`;
      } else {
        svgPaths += `<path d="M${pRight},${pMidY} L${midX},${pMidY}"/>`;

        const childCYs = u.childUnitKeys.map(ck => {
          const cu = units[ck]; if (!cu) return pMidY;
          return (cu.y - minY) + unitDim(cu.key).h / 2;
        });
        const topY    = Math.min(...childCYs);
        const bottomY = Math.max(...childCYs);

        svgPaths += `<path d="M${midX},${topY} L${midX},${bottomY}"/>`;

        u.childUnitKeys.forEach(ck => {
          const cu = units[ck]; if (!cu) return;
          const cdim = unitDim(cu.key);
          const cx2 = cu.x - minX;
          const cy2 = (cu.y - minY) + cdim.h / 2;
          svgPaths += `<path d="M${midX},${cy2} L${cx2},${cy2}"/>`;
        });
      }
    }
  });

  /* ---- 6. 卡片 HTML ---- */
  let cardsHtml = '';

  Object.values(units).forEach(u => {
    if (u.x === undefined) return;
    const dim = unitDim(u.key);

    // 排序：男在前
    const sorted = u.members.slice().sort((a, b) => {
      const pa = pm[a], pb = pm[b];
      if (pa.gender === 'male' && pb.gender !== 'male') return -1;
      if (pa.gender !== 'male' && pb.gender === 'male') return 1;
      return a - b;
    });

    // 家庭单元容器
    const unitLeft = u.x - minX;
    const unitTop  = u.y - minY;
    cardsHtml += `<div class="tfu" style="left:${unitLeft}px;top:${unitTop}px;width:${dim.w}px;height:${dim.h}px;">`;

    sorted.forEach((pid, idx) => {
      const p = pm[pid];
      if (!p) return;

      const isMale     = p.gender === 'male';
      const isFemale   = p.gender === 'female';
      const isDeceased = p.living_status === 'deceased';
      const isSelected = selectedNodeId == pid;

      const genderCls   = isMale ? 'male' : (isFemale ? 'female' : 'unknown');
      const deceasedCls = isDeceased ? ' deceased' : '';
      const selectedCls = isSelected ? ' selected' : '';

      // 头像（使用 SVG 轮廓）
      const avatarColor = isDeceased ? '#aaa' : (isMale ? '#5ba7d9' : '#d97ba8');
      const avatarSvg = `<svg viewBox="0 0 40 40" width="30" height="30" xmlns="http://www.w3.org/2000/svg">
        <circle cx="20" cy="14" r="9" fill="${avatarColor}" opacity="0.9"/>
        <ellipse cx="20" cy="35" rx="14" ry="10" fill="${avatarColor}" opacity="0.7"/>
      </svg>`;

      let cardStyle, cardLeft, cardTop, cardW, cardH;
      if (isVertical) {
        // 竖排：夫妻左右并排
        cardLeft = idx * (CARD_W + SPOUSE_GAP);
        cardTop  = 0;
        cardW    = CARD_W;
        cardH    = CARD_H;
      } else {
        // 横排：夫妻上下叠放
        cardLeft = 0;
        cardTop  = idx * (CARD_H + SPOUSE_GAP);
        cardW    = CARD_W;
        cardH    = CARD_H;
      }

      cardsHtml += `<div
        class="tfc ${genderCls}${deceasedCls}${selectedCls}"
        style="left:${cardLeft}px;top:${cardTop}px;width:${cardW}px;height:${cardH}px;"
        onclick="event.stopPropagation();treeSelectNode(${pid})"
        ondblclick="event.stopPropagation();openPersonDetail(${pid},{onSave:loadTreeData,onDelete:loadTreeData})"
        title="${escHtml(p.name)}${p.birth_date?' ('+p.birth_date+')':''}"
      >
        <div class="tfc-avatar">${avatarSvg}</div>
        <div class="tfc-name">${escHtml(p.name)}</div>
        ${p.birth_date ? `<div class="tfc-date">${p.birth_date.slice(0,4)}</div>` : ''}
      </div>`;
    });

    cardsHtml += `</div>`;
  });

  /* ---- 7. 渲染到 DOM ---- */
  container.innerHTML = `
    <div id="treeCanvas" style="position:absolute;inset:0;overflow:hidden;cursor:grab;user-select:none;"
         onclick="treeSelectNode(null)">
      <div id="treeInner" style="position:absolute;left:${treeOffsetX}px;top:${treeOffsetY}px;
           transform:scale(${treeScale});transform-origin:0 0;
           width:${canvasW}px;height:${canvasH}px;">
        <svg xmlns="http://www.w3.org/2000/svg" class="tree-edges"
             width="${canvasW}" height="${canvasH}"
             style="position:absolute;left:0;top:0;pointer-events:none;z-index:1;overflow:visible;">
          ${svgPaths}
        </svg>
        ${cardsHtml}
      </div>
    </div>
    <div class="tree-controls">
      <button class="btn btn-sm" onclick="treeZoom(0.15)" title="放大">＋</button>
      <button class="btn btn-sm" onclick="treeZoom(-0.15)" title="缩小">－</button>
      <button class="btn btn-sm" onclick="treeReset()" title="重置视图">⊙</button>
    </div>`;

  const canvas = document.getElementById('treeCanvas');
  if (canvas) initTreeDrag(canvas);
}

// ============================================================
// 交互
// ============================================================
function treeSelectNode(pid) {
  document.querySelectorAll('.tfc.selected').forEach(el => el.classList.remove('selected'));
  if (!pid || selectedNodeId == pid) { selectedNodeId = null; return; }
  selectedNodeId = pid;
  document.querySelectorAll('.tfc').forEach(el => {
    const oc = el.getAttribute('onclick') || '';
    if (oc.includes(`treeSelectNode(${pid})`)) el.classList.add('selected');
  });
}

function treeZoom(delta) {
  treeScale = Math.max(0.2, Math.min(3, treeScale + delta));
  const inner = document.getElementById('treeInner');
  if (inner) inner.style.transform = `scale(${treeScale})`;
}

function treeReset() {
  treeScale = 1; treeOffsetX = 40; treeOffsetY = 30;
  loadTreeData();
}

function initTreeDrag(canvas) {
  canvas.addEventListener('mousedown', e => {
    if (e.target.closest('.tfc')) return;
    isDragging = true;
    canvas.style.cursor = 'grabbing';
    startDragX = e.clientX; startDragY = e.clientY;
    const inner = document.getElementById('treeInner');
    if (inner) { startOX = parseInt(inner.style.left)||0; startOY = parseInt(inner.style.top)||0; }
  });
  const onMove = e => {
    if (!isDragging) return;
    const inner = document.getElementById('treeInner');
    if (!inner) return;
    treeOffsetX = startOX + e.clientX - startDragX;
    treeOffsetY = startOY + e.clientY - startDragY;
    inner.style.left = treeOffsetX + 'px';
    inner.style.top  = treeOffsetY + 'px';
  };
  const onUp = () => { isDragging = false; if (canvas) canvas.style.cursor = 'grab'; };
  canvas.addEventListener('mousemove', onMove);
  canvas.addEventListener('mouseup',   onUp);
  canvas.addEventListener('mouseleave',onUp);
  canvas.addEventListener('wheel', e => {
    e.preventDefault();
    treeZoom(e.deltaY < 0 ? 0.1 : -0.1);
  }, { passive: false });
}

// ============================================================
// 世代视图
// ============================================================
function renderGenerationView(persons, container) {
  const genMap = {};
  persons.forEach(p => { const g = p.generation||0; if (!genMap[g]) genMap[g]=[]; genMap[g].push(p); });
  const keys = Object.keys(genMap).sort((a,b)=>+a - +b);
  if (!keys.length) { container.innerHTML = '<div class="empty-state"><p>暂无数据</p></div>'; return; }
  container.innerHTML = `<div style="padding:20px;overflow-y:auto;height:100%">
    ${keys.map(g=>`
      <div class="gen-section">
        <div class="gen-header">
          <div class="gen-badge">${+g||'?'}</div>
          <span class="gen-title">${+g?`第${g}世`:'未分配世代'}</span>
          <span class="gen-count">${genMap[g].length} 人</span>
        </div>
        <div class="gen-grid">
          ${genMap[g].map(p=>`
            <div class="gen-person-card" onclick="openPersonDetail(${p.id},{onSave:loadTreeData,onDelete:loadTreeData})">
              ${avatarEl(p)}
              <div><div class="card-name">${escHtml(p.name)}</div>
              <div style="font-size:11px;color:var(--text3)">${genderBadge(p.gender)} ${livingBadge(p.living_status)}</div></div>
            </div>`).join('')}
        </div>
      </div>`).join('')}
  </div>`;
}

// ============================================================
// 分支视图
// ============================================================
function renderBranchView(persons, container) {
  const branchMap = {};
  persons.forEach(p => { const b = p.branch||'未分配分支'; if (!branchMap[b]) branchMap[b]=[]; branchMap[b].push(p); });
  const keys = Object.keys(branchMap).sort();
  if (!keys.length) { container.innerHTML = '<div class="empty-state"><p>暂无数据</p></div>'; return; }
  container.innerHTML = `<div style="padding:20px;overflow-y:auto;height:100%">
    ${keys.map(b=>`
      <div class="gen-section">
        <div class="gen-header">
          <span class="gen-title">${escHtml(b)}</span>
          <span class="gen-count">${branchMap[b].length} 人</span>
        </div>
        <div class="gen-grid">
          ${branchMap[b].map(p=>`
            <div class="gen-person-card" onclick="openPersonDetail(${p.id},{onSave:loadTreeData,onDelete:loadTreeData})">
              ${avatarEl(p)}
              <div><div class="card-name">${escHtml(p.name)}</div>
              <div style="font-size:11px;color:var(--text3)">${genderBadge(p.gender)} ${p.generation?`第${p.generation}世`:''}</div></div>
            </div>`).join('')}
        </div>
      </div>`).join('')}
  </div>`;
}
