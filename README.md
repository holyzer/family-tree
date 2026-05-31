# 本地化 Web 家谱系统

## 快速启动

```bash
cd family-tree
npm install
npm start
```

浏览器访问：http://localhost:3000

## 功能清单

- ✅ 首页仪表盘（统计卡片、世代分布、最近更新）
- ✅ 成员管理（新增/编辑/删除/详情/批量编辑）
- ✅ 关系管理（父母/配偶/子女，血亲/姻亲）
- ✅ 家谱树图（树形图、世代视图、分支视图）
- ✅ 成员列表检索与多条件筛选
- ✅ 统计分析（性别、健在、世代、分支、资料完整度）
- ✅ 数据导入导出（JSON备份、CSV导出/导入）
- ✅ 系统设置（家族名称、根节点、显示规则）
- ✅ 操作日志（最近100条）

## 目录结构

```
family-tree/
├── server.js         # 后端 API 服务
├── db.js             # SQLite 数据库初始化
├── package.json
├── data/             # 数据库 & 头像（自动创建）
├── backups/          # 备份文件（手动存放）
└── public/
    ├── index.html
    ├── css/style.css
    └── js/
        ├── api.js        # API 封装
        ├── utils.js      # 工具函数
        ├── components.js # 通用组件
        └── pages/
            ├── dashboard.js
            ├── members.js
            ├── tree.js
            ├── stats.js
            ├── data.js
            └── settings.js
```

## 技术栈

- 后端：Node.js + Express + better-sqlite3
- 前端：原生 HTML/CSS/JS（无框架，零依赖）
- 数据库：SQLite（单文件，`data/family.db`）
- 树图：原生 SVG + CSS 布局

## Docker 部署

```dockerfile
FROM node:20-alpine
WORKDIR /app
COPY . .
RUN npm install
EXPOSE 3000
CMD ["node", "server.js"]
```

```bash
docker build -t family-tree .
docker run -d -p 3000:3000 -v $(pwd)/data:/app/data family-tree
```
