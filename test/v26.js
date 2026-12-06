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
// новичок: только банк и кнопки
// 0.33: облик героя (раса + класс), оружие по классам, компаньоны
run("S.xp=xpAtLevel(12)");
chk('default look',run("JSON.stringify(heroLook())")==='{"cls":"warrior","hs":1}');
chk('weapon names per class',run("GEAR.weapon.map(g=>g.n).join()").startsWith('Деревянный меч')&&run("GEAR.weapon.length")===8);
act('setcls','mage');
chk('class changed, weapon override cleared',run("S.hero.cls")==='mage'&&run("GEAR.weapon[0].n")==='Посох-коряга');


act('sethair','5');
chk('hairstyle set, class kept',run("S.hero.hs===5&&S.hero.cls==='mage'"));
const ha=run("heroArt(12)");
chk('heroArt is layered images',ha.includes('assets/hero2/mage-a'));
chk('avatar is paper-doll',run("heroAvatar()").includes('pxav'));
run("UI.tab='hero';render()");
chk('hero tab: look button',app().includes('data-act="look"')&&app().includes('class="h2"'));
chk('weapon slot rarity r1 at L12',app().includes('wslot r1'));
run("S.xp=xpAtLevel(46)");run("render()");chk('lvl 46: legendary r4',app().includes('wslot r4'));
run("S.xp=xpAtLevel(12)");run("render()");
act('look');chk('look sheet: hairstyles and classes',lay().includes('data-act="sethair"')&&lay().includes('data-act="setcls" data-v="rogue"'));
act('gear');chk('inventory: weapon tab only',(lay().match(/data-act="equip"/g)||[]).length===8&&lay().includes('data-act="geartab"'));
act('geartab','armor');chk('inventory: armor tab',(lay().match(/data-s="armor"/g)||[]).length===6);
act('geartab','soon');chk('inventory: 4 locked soon',(lay().match(/islot lock/g)||[]).length===4);act('geartab','weapon');
act('close');
const fsx=require('fs'),root=require('path').dirname(require('path').resolve(process.argv[2]))+'/../assets/';
let miss=[];['warrior','mage','ranger','rogue'].forEach(c=>{for(let i=1;i<=6;i++)['-a'+i,'-a'+i+'-i'].forEach(x=>{if(!fsx.existsSync(root+'hero2/'+c+x+'.webp'))miss.push(c+x)});for(let i=1;i<=8;i++)['-w'+i,'-w'+i+'-i'].forEach(x=>{if(!fsx.existsSync(root+'hero2/'+c+x+'.webp'))miss.push(c+x)});for(let i=1;i<=16;i++)if(!fsx.existsSync(root+'hero2/'+c+'-h'+i+'.webp'))miss.push(c+'h'+i)});
for(let i=1;i<=16;i++)if(!fsx.existsSync(root+'hero2/h'+i+'-i.webp'))miss.push('hi'+i);for(let i=1;i<=10;i++)if(!fsx.existsSync(root+'pet2/s'+i+'.webp'))miss.push('s'+i);
chk('all sprites exist ('+miss.join(',')+')',miss.length===0);
// компаньоны: волка нет, первый питомец слайм
chk('default pet slime',run("petKind()")==='slime'&&run("petInfo().stageName")==='Капля'&&run("PETS.length")===1);
chk('no other pets to switch',run("switchPet('cat')")===false);









// миграция: старое сохранение с волком становится слаймом
const oldSave=JSON.stringify({onboarded:true,pet:{food:3,xp:12,fedOn:null,name:'Уголёк',kind:'wolf'},petBox:{wolf:{xp:1}}});
ctx.localStorage.getItem=()=>oldSave;run("S=load()");run("petInfo()");
chk('old wolf save migrated to slime with same progress',run("S.pet.kind==='slime'&&S.pet.xp===12&&S.pet.food===3&&S.pet.name==='Желе'&&!S.petBox"));
const oldSave2=JSON.stringify({onboarded:true,pet:{food:1,xp:2,fedOn:null,name:'Бобик'}});
ctx.localStorage.getItem=()=>oldSave2;run("S=load()");
chk('custom name kept on migration',run("S.pet.name")==='Бобик'&&run("petKind()")==='slime');
ctx.localStorage.getItem=()=>null;run("S=defaults();S.onboarded=true;S.tourSeen=true;S.accounts=[{id:'a',name:'Карта',type:'card',bal0:100000}];S.xp=xpAtLevel(15)");
run("UI.tab='hero';render()");chk('pet card has forms button',app().includes('data-act="petgrow"')&&app().includes('pet-img'));
act('pets');chk('pets sheet shows 10 slime forms',(lay().match(/class="pst/g)||[]).length===10);
chk('future forms hidden',(lay().match(/pst hid/g)||[]).length===8);
act('close');
// предупреждение о level-up: компаньон в списке открытий
chk('unlock list has hairstyle',run("unlockedBetween(2,3)").some(x=>x.includes('Ирокез')));
console.log(bad?'FAILED '+bad:'ALL OK');
