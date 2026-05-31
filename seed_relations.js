const rels = [
  {from_person_id:1,to_person_id:2,relation_type:'spouse'},
  {from_person_id:1,to_person_id:3,relation_type:'child'},
  {from_person_id:3,to_person_id:1,relation_type:'father'},
  {from_person_id:1,to_person_id:4,relation_type:'child'},
  {from_person_id:4,to_person_id:1,relation_type:'father'},
  {from_person_id:3,to_person_id:5,relation_type:'spouse'},
  {from_person_id:3,to_person_id:6,relation_type:'child'},
  {from_person_id:6,to_person_id:3,relation_type:'father'},
  {from_person_id:4,to_person_id:7,relation_type:'child'},
  {from_person_id:7,to_person_id:4,relation_type:'father'},
  {from_person_id:7,to_person_id:8,relation_type:'spouse'},
  {from_person_id:6,to_person_id:9,relation_type:'child'},
  {from_person_id:6,to_person_id:10,relation_type:'child'},
];

async function run() {
  for (const rel of rels) {
    const r = await fetch('http://localhost:3000/api/relations', {
      method:'POST', headers:{'Content-Type':'application/json'}, body: JSON.stringify(rel)
    });
    const d = await r.json();
    console.log(rel.relation_type, rel.from_person_id, '->', rel.to_person_id, d.ok||d.error||'');
  }
  const stats = await (await fetch('http://localhost:3000/api/stats')).json();
  console.log('统计:', JSON.stringify(stats));
}
run();
