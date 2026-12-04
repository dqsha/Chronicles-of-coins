// 0.31: новая структура вкладок и лёгкая главная
const fs=require('fs');const h=fs.readFileSync(process.argv[2],'utf8');
const m=h.match(/<script>([\s\S]*?)<\/script>/);let bad=0;const chk=(n,c)=>{if(!c){bad++;console.log('FAIL',n)}else console.log('ok  ',n)};
const src=m[1].replace(/try\{start\(\)\}catch\(e\)\{showFatal\(e\)\}\s*$/,'');
const vm=require('vm');const els={};const mk=()=>({focus(){},innerHTML:'',classList:{add(){},remove(){},toggle(){}},dataset:{},style:{setProperty(){}},querySelectorAll:()=>[],querySelector:()=>null,addEventListener(){}});
const ctx={console,setTimeout,clearTimeout,clearInterval,setInterval:()=>1,localStorage:{getItem(){return null},setItem(){}},document:{body:mk(),documentElement:mk(),getElementById:i=>els[i]||(els[i]=mk()),querySelector:s=>els[s]||(els[s]=mk()),querySelectorAll:()=>[],addEventListener(){},createElement:()=>mk()},window:{addEventListener(){},scrollTo(){},matchMedia:()=>({matches:false})},Date,Math,JSON,Intl,Image:function(){},navigator:{},performance:{now:()=>0},requestAnimationFrame(){},fetch:undefined};
ctx.window.document=ctx.document;ctx.self=ctx.window;vm.createContext(ctx);vm.runInContext(src,ctx);
const run=c=>vm.runInContext(c,ctx);const app=()=>els['#app'].innerHTML,lay=()=>els['#layer'].innerHTML;
const act=(a,v)=>{ctx.__el={dataset:{v},disabled:false};run(`act('${a}',__el)`)};
const near=(a,b)=>Math.abs(a-b)<0.01;
run("S=defaults();S.onboarded=true;S.tourSeen=true;S.accounts=[{id:'a',name:'Карта',type:'card',bal0:100000}];NOW='2026-11-11'");
// 0.60: итог недели, одна цифра на главной, приём записей из бота, сервер бота
run("S=defaults();S.onboarded=true;S.tourSeen=true;S.accounts=[{id:'a',name:'Карта',type:'card',bal0:300000}];NOW='2026-11-22'");
// одна цифра «осталось на сегодня»
run("UI.tab='home';render()");let hh=app();
chk('home: daily line = bank/30',hh.includes('Можно тратить в день')&&/10\s000/.test(hh.slice(hh.indexOf('Можно тратить в день'))));
chk('home: one daily line only',hh.split('Можно тратить в день').length===2);
run("addTx({type:'exp',amount:1000,cat:'food',acc:'a'});render()");hh=app();
chk('today card has no day plan dup',!hh.includes('class="dplan"'));
// итог недели
run("S.tx=[];['2026-11-16','2026-11-17','2026-11-18'].forEach((d,i)=>addTx({type:'exp',amount:1000*(i+1),cat:'food',acc:'a',date:d}));addTx({type:'exp',amount:9000,cat:'food',acc:'a',date:'2026-11-10'})");
chk('week key on sunday = this week',run("wkKey()")==='2026-11-16');
run("UI.tab='home';render()");hh=app();
chk('week card shows on sunday',hh.includes('Итог недели')&&/6\s000/.test(hh)&&hh.includes('16–22 ноября'));
chk('week compare to previous',hh.includes('меньше'));
act('wkseen','2026-11-16');hh=app();chk('week card hides after ok',!hh.includes('Итог недели'));
run("NOW='2026-11-24'");chk('tuesday: previous week',run("wkKey()")==='2026-11-16');
run("NOW='2026-11-26'");chk('thursday: no card',run("wkKey()")===null);
run("NOW='2026-11-22'");
// приём записей из бота
run("S.tx=[];addTx({type:'exp',amount:900,cat:'food',acc:'a',note:'Кофе'})");
const n=run("botImport([{id:'b1',type:'exp',amount:1200,note:'кофе',date:'2026-11-22'},{id:'b2',type:'inc',amount:250000,note:'Зарплата',date:'2026-11-21'},{id:'b3',type:'exp',amount:-5,note:'x'},{id:'b4',type:'exp',amount:500,note:'Что-то',date:'2099-01-01'}])");
chk('bot import: valid items only',n===3);
chk('bot import: guesses category by same note',run("S.tx.find(x=>x.amount===1200).cat")==='food');
chk('bot import: keeps past date',run("S.tx.find(x=>x.amount===250000).date")==='2026-11-21');
chk('bot import: future date -> today',run("S.tx.find(x=>x.amount===500).date")==='2026-11-22');
chk('bot import: unknown note -> no category',!run("S.tx.find(x=>x.amount===500).cat"));
chk('bot import: no duplicates',run("botImport([{id:'b1',type:'exp',amount:1200,note:'кофе'}])")===0);
chk('remind default on at 21',run("defaults().remind.on")===true&&run("defaults().remind.h")===21);
chk('botSync safe without server',(run("botSync(true)"),true));
// сервер бота: разбор сообщений, напоминания, проверка подписи
(async()=>{
  const W=await import('data:text/javascript;base64,'+Buffer.from(fs.readFileSync(require('path').join(__dirname,'..','bot','worker.js'))).toString('base64'));
  const T='2026-11-22',P=l=>W.parseLine(l,T)||{};
  chk('parse: кофе 1200',P('кофе 1200').amount===1200&&P('кофе 1200').note==='Кофе'&&P('кофе 1200').type==='exp');
  chk('parse: spaces in number',P('такси 2 500').amount===2500);
  chk('parse: 2,5к',P('обед 2,5к').amount===2500);
  chk('parse: income +',P('+250000 зарплата').type==='inc');
  chk('parse: income word',P('Зарплата 300к').type==='inc'&&P('Зарплата 300к').amount===300000);
  chk('parse: вчера',P('вчера продукты 8400').date==='2026-11-21'&&P('вчера продукты 8400').note==='Продукты');
  chk('parse: тг removed',P('бензин 15000 тг').note==='Бензин');
  chk('parse: no number -> null',W.parseLine('привет',T)===null);
  chk('parse: several lines',W.parseMessage('кофе 900\nтакси 1500',T).length===2);
  const at=(h)=>Date.UTC(2026,10,22,h-5,10);
  const u={chat:1,remind:{on:true,h:21},tz:300};
  chk('remind: at 21 local, nothing today',W.needRemind(Object.assign({last:'2026-11-21'},u),at(21)));
  chk('remind: not other hour',!W.needRemind(Object.assign({last:'2026-11-21'},u),at(20)));
  chk('remind: not if recorded today',!W.needRemind(Object.assign({last:'2026-11-22'},u),at(21)));
  chk('remind: not if wrote bot today',!W.needRemind(Object.assign({botDay:'2026-11-22'},u),at(21)));
  chk('remind: once per day',!W.needRemind(Object.assign({sent:'2026-11-22'},u),at(21)));
  chk('remind: off',!W.needRemind(Object.assign({},u,{remind:{on:false,h:21}}),at(21)));
  // подпись initData: собираем как Telegram и проверяем
  const cr=require('crypto'),tok='123:ABC',user=JSON.stringify({id:42,first_name:'Андрей'}),ad=String(Math.floor(Date.now()/1000));
  const dcs=['auth_date='+ad,'user='+user].sort().join('\n');
  const sec=cr.createHmac('sha256','WebAppData').update(tok).digest(),hash=cr.createHmac('sha256',sec).update(dcs).digest('hex');
  const good=new URLSearchParams({user:user,auth_date:ad,hash:hash}).toString();
  chk('initData: valid accepted',((await W.checkInitData(good,tok,86400))||{}).id===42);
  chk('initData: wrong token rejected',(await W.checkInitData(good,'999:X',86400))===null);
  chk('initData: tampered rejected',(await W.checkInitData(good.replace('42','43'),tok,86400))===null);
  console.log(bad?bad+' FAILED':'BOT OK');process.exitCode=bad?1:0;
})();
