'use strict';
// Читаем только уже проверенный JSON из stdin. Движок общий с локальной страницей.
const Study=require('../src/study.js');
const F=require('../src/fluency.js');
const K=require('../src/kinetics.js');
const M=require('../src/metrics.js');
const {history,ids,series,details,mode}=JSON.parse(require('node:fs').readFileSync(0,'utf8'));
const wanted=new Set(ids);
const chosen=F.unique(history).filter(r=>wanted.has(r.sessionId)&&K.valid(r));
const sections=series?M.series(chosen).map(x=>x.rows):chosen.map(r=>[r]);
for(const rows of sections){
  const result=Study.findings(F.data(rows,history,mode),history,details);
  process.stdout.write(JSON.stringify(result)+'\n');
}
