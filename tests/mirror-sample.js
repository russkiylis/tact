// Искусственный набор для проверки браузера, адаптации и двух анализаторов.
const T=require('../src/engine.js'),A=require('../src/adaptive.js'),H=require('../src/chronicle.js'),X=require('../src/mirror.js');
const stamp=d=>new Date(Date.UTC(2026,11,d,11)).toISOString();
function sample({day=25,n=10,errors=4,others=10,control=0,extra=false,enabled=true,config=null,seq=null}={}){
  const c=config||T.recipe('en','home','mix');
  if(A.eligible(c)&&enabled)c.adapt=A.blank();
  const r=new H.Session(c,0,true,day.toString(16).padStart(32,'0'));
  let t=0;
  const groups=seq||[];
  if(!seq)for(let i=0;i<Math.max(n,others);i++){
    const focus=extra?'sk':'';
    if(extra)for(const word of ['had','dash','glass'])groups.push({word});
    if(i<n)groups.push({word:i%2?'flask':'ask',focus,why:extra?'зеркало':'обычная',miss:i<errors?'l':''});
    if(i<others)groups.push({word:i%2?'flak':'dk',miss:i<control?'l':''});
  }
  for(const g of groups){
    const {word,focus='',why}=g;
    for(const [j,want] of [...word+' '].entries()){
      const mistake=g.at===j||g.at===undefined&&j===word.length-1;
      let start=j===0;
      function tap(ch){
        const code=X.locate(c.lang,ch)?.code||ch;
        const a=r.press(want,ch,code,t,stamp(day),{group:start?{word,focus,why}:undefined});
        if(start)A.logStart(c,focus);
        if(focus)A.logPair(c,a);
        start=false;r.release(code,t+64);t+=ch===want?270:177;
      }
      if(mistake&&g.miss)for(const ch of g.miss)tap(ch);
      tap(want);
    }
  }
  const done=r.finish(t,'manual',new Date(Date.parse(stamp(day))+t).toISOString());
  done.technique='new';
  return done;
}
module.exports={sample,stamp};
