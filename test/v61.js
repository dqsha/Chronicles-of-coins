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
// 0.61: режимы, Итоги, настройки вида, перевод «поменять местами», цель-квест
run("S=defaults();S.onboarded=true;S.tourSeen=true;S.accounts=[{id:'a',name:'Карта',type:'card',bal0:300000},{id:'b',name:'Нал',type:'cash',bal0:5000}];NOW='2026-11-22'");
run("addTx({type:'exp',amount:4000,cat:'food',acc:'a'});addTx({type:'inc',amount:50000,cat:'salary',acc:'a'})");
run("applyMode(true);UI.tab='hero';render()");let hh=app();
chk('plain mode: hero tab becomes summary',hh.includes('Итоги')&&hh.includes('t-msum')&&hh.includes('t-wsum')&&!hh.includes('Уровень'));
chk('plain mode: tab label',els['#tabbar'].innerHTML.includes('Итоги'));
run("UI.tab='home';render()");chk('plain mode: no hero strip on home',!app().includes('herostrip'));
act('herohome');run("UI.tab='home';render()");chk('hero strip can be turned on in plain mode',app().includes('herostrip'));
run("applyMode(false);UI.tab='hero';render()");chk('game mode: hero tab back',app().includes('Уровень'));
chk('game preset: hero on home',run("heroOnHome()")===true);
// шрифт и крупный текст
act('fonttoggle');chk('font switch stored',run("S.font")==='plain');act('fonttoggle');chk('font back to pixel',run("S.font")==='pixel');
act('bigtoggle');chk('big text stored',run("S.big")===true);
// итог недели выключается
act('weektoggle');chk('week card can be hidden',run("S.noWeek")===true&&run("weekCard()")==='');
// перевод: поменять местами
run("UI.F=newF('exp');UI.F.type='tr';UI.F.acc='a';UI.F.to='b';openSheet('add')");chk('swap button shown',lay().includes('data-act="trswap"'));
act('trswap');chk('swap exchanges accounts',run("UI.F.acc")==='b'&&run("UI.F.to")==='a');
// цель как квест
run("S.goals=[{id:'g',name:'Телефон',target:100000,icon:'📱',contribs:[{amt:25000,date:'2026-11-20'}]}]");
chk('goal row is a quest in game mode',run("goalRow(S.goals[0])").includes('Квест'));
run("S.calm=true");chk('plain goal row stays plain',!run("goalRow(S.goals[0])").includes('Квест'));
// настройки: режим и вид сверху
run("S.calm=false;openSheet('data')");const L=lay();
chk('settings order: mode, look, home before profile',L.indexOf('Режим')<L.indexOf('Внешний вид')&&L.indexOf('Внешний вид')<L.indexOf('Профиль'));
// 0.61.1: повтор той же вкладки не перерисовывает экран; быстрая трата — со счёта по умолчанию
run("S.calm=false;UI.sheet=null;UI.tab='list';render()");els['#app'].innerHTML='MARK';act('tab','list');chk('same tab tap: no re-render',els['#app'].innerHTML==='MARK');
act('tab','home');chk('other tab renders',els['#app'].innerHTML!=='MARK');
run("S.tx=[];addTx({type:'exp',amount:700,cat:'food',acc:'b',note:'Кофе'});addTx({type:'exp',amount:700,cat:'food',acc:'b',note:'Кофе'});S.defAcc='a'");
{const tx=run("JSON.stringify(quickAdd(0))");chk('quick add uses default account',JSON.parse(tx).acc==='a')}
// 0.61.1: сумма на день ровная — на 30 дней, не раздувается к концу месяца
run("S=defaults();S.onboarded=true;S.tourSeen=true;S.payday=null;S.accounts=[{id:'a',name:'Карта',type:'card',bal0:300000}];S.tx=[];NOW='2026-12-29'");
chk('per day = bank/30 at month end',run("forecast().perDay")===10000&&run("todayLeft()").includes('10'));
run("NOW='2026-12-02'");chk('same at month start',run("forecast().perDay")===10000);
// обновление: не зацикливается
chk('update helper exists',run("typeof goVersion")==='function');
console.log(bad?bad+' FAILED':'V61 OK');
