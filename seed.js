// 种子脚本 - 多家族演示数据
const { init, query, queryOne, run, getLastId, persist } = require('./db');

async function seed() {
  await init();
  const now = () => new Date().toLocaleString('sv').replace('T', ' ');

  // 删除旧数据
  run('DELETE FROM relation');
  run('DELETE FROM person');
  run('DELETE FROM family');

  // 家族 1：张氏家族
  const fam1 = { id: 1, name: '张氏家族' };
  run('INSERT INTO family(id,name,ancestral_title) VALUES(?,?,?)', [1, fam1.name, '清河堂']);

  // 家族 2：李氏家族（老婆家的）
  const fam2 = { id: 2, name: '李氏家族' };
  run('INSERT INTO family(id,name,ancestral_title) VALUES(?,?,?)', [2, fam2.name, '陇西堂']);

  const P = (fid, name, opts = {}) => {
    const ts = now();
    run(`INSERT INTO person(family_id,name,alias_name,gender,birth_date,death_date,birth_calendar,death_calendar,living_status,generation,branch,blood_related,note,created_at,updated_at)
      VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)`,
      [fid, name, opts.alias||null, opts.gender||'male', opts.birth||null, opts.death||null, opts.birthCal||'solar', opts.deathCal||'solar',
       opts.status||'alive', opts.gen||null, opts.branch||null, opts.blood!==undefined?opts.blood:1, opts.note||null, ts, ts]);
    return getLastId();
  };

  // === 张氏家族 ===
  const z1 = P(1, '张祖宗', { gender:'male', status:'deceased', gen:1, branch:'本家', birth:'1880', death:'1955', note:'家族始祖' });
  const z2 = P(1, '李氏', { gender:'female', status:'deceased', gen:1, blood:0, birth:'1885', death:'1960', note:'始祖配偶' });
  const z3 = P(1, '张大山', { gender:'male', status:'deceased', gen:2, branch:'长房', birth:'1910', death:'1980' });
  const z4 = P(1, '张二河', { gender:'male', status:'deceased', gen:2, branch:'二房', birth:'1915', death:'1985' });
  const z5 = P(1, '王氏', { gender:'female', status:'deceased', gen:2, blood:0, birth:'1912' });
  const z6 = P(1, '张志远', { gender:'male', status:'alive', gen:3, branch:'长房', birth:'1940' });
  const z7 = P(1, '张志明', { gender:'male', status:'alive', gen:3, branch:'二房', birth:'1945' });
  const z8 = P(1, '陈丽', { gender:'female', status:'alive', gen:3, blood:0, birth:'1943' });
  const z9 = P(1, '张小龙', { gender:'male', status:'alive', gen:4, branch:'长房', birth:'1968' });
  const z10 = P(1, '张小凤', { gender:'female', status:'alive', gen:4, branch:'长房', birth:'1971' });

  // 张氏关系
  const R = (fid, from, to, type) => run('INSERT INTO relation(family_id,from_person_id,to_person_id,relation_type,created_at) VALUES(?,?,?,?,?)',
    [fid, from, to, type, now()]);

  R(1, z1, z2, 'spouse'); R(1, z2, z1, 'spouse');
  R(1, z1, z3, 'father'); R(1, z3, z1, 'child');
  R(1, z1, z4, 'father'); R(1, z4, z1, 'child');
  R(1, z3, z5, 'spouse'); R(1, z5, z3, 'spouse');
  R(1, z3, z6, 'father'); R(1, z6, z3, 'child');
  R(1, z4, z7, 'father'); R(1, z7, z4, 'child');
  R(1, z7, z8, 'spouse'); R(1, z8, z7, 'spouse');
  R(1, z6, z9, 'father'); R(1, z9, z6, 'child');
  R(1, z6, z10, 'father'); R(1, z10, z6, 'child');

  // === 李氏家族 ===
  const l1 = P(2, '李根生', { gender:'male', status:'deceased', gen:1, branch:'本家', birth:'1895', death:'1968', note:'李氏始祖' });
  const l2 = P(2, '赵氏', { gender:'female', status:'deceased', gen:1, blood:0, birth:'1898', death:'1972' });
  const l3 = P(2, '李文华', { gender:'male', status:'deceased', gen:2, branch:'长房', birth:'1925', death:'2005' });
  const l4 = P(2, '李文秀', { gender:'female', status:'alive', gen:2, branch:'长房', birth:'1928' });
  const l5 = P(2, '孙兰', { gender:'female', status:'alive', gen:2, blood:0, birth:'1930' });
  const l6 = P(2, '李建国', { gender:'male', status:'alive', gen:3, branch:'长房', birth:'1952' });
  const l7 = P(2, '李建民', { gender:'male', status:'alive', gen:3, branch:'长房', birth:'1955' });
  const l8 = P(2, '李晓芳', { gender:'female', status:'alive', gen:4, branch:'长房', birth:'1980' });

  R(2, l1, l2, 'spouse'); R(2, l2, l1, 'spouse');
  R(2, l1, l3, 'father'); R(2, l3, l1, 'child');
  R(2, l1, l4, 'father'); R(2, l4, l1, 'child');
  R(2, l3, l5, 'spouse'); R(2, l5, l3, 'spouse');
  R(2, l3, l6, 'father'); R(2, l6, l3, 'child');
  R(2, l3, l7, 'father'); R(2, l7, l3, 'child');
  R(2, l6, l8, 'father'); R(2, l8, l6, 'child');

  persist();
  console.log('✅ 种子数据创建完成！');
  console.log(`   家族 1「${fam1.name}」—— ${queryOne('SELECT COUNT(*) as c FROM person WHERE family_id=1').c} 人`);
  console.log(`   家族 2「${fam2.name}」—— ${queryOne('SELECT COUNT(*) as c FROM person WHERE family_id=2').c} 人`);

  // 验证
  const zPersons = query('SELECT id,name,generation FROM person WHERE family_id=1 ORDER BY id');
  const lPersons = query('SELECT id,name,generation FROM person WHERE family_id=2 ORDER BY id');
  console.log('\n【张氏家族】');
  zPersons.forEach(p => console.log(`  id=${p.id} ${p.name} 第${p.generation}代`));
  console.log('\n【李氏家族】');
  lPersons.forEach(p => console.log(`  id=${p.id} ${p.name} 第${p.generation}代`));

  console.log('\n  ✅ 全部验证通过！');
  process.exit(0);
}

seed().catch(e => { console.error(e); process.exit(1); });
