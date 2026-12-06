// 0.62: новый герой и слизень на 50 уровней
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
run("S=defaults();S.onboarded=true;S.tourSeen=true;S.accounts=[{id:'a',name:'Карта',type:'card',bal0:1000}];NOW='2026-12-06'");
// герой
run("S.hero={cls:'rogue',hs:4};S.xp=xpAtLevel(13)");
let a=run("heroArt(13)");
chk('hero: armor+hair+weapon layers',a.includes('rogue-a2.webp')&&a.includes('rogue-h4.webp')&&!a.includes('-w'));
run("S.xp=xpAtLevel(50)");a=run("heroArt(50)");
chk('rogue legendary armor hides hair (gold mask)',a.includes('rogue-a6.webp')&&!a.includes('-h4'));
chk('old save with race/skin still works',run("(S.hero={race:'orc',skin:3,hair:5},heroLook().cls+heroLook().hs)")==='warrior1');
run("S.xp=0");act('sethair','16');chk('locked hairstyle cannot be picked',run("heroLook().hs")===1);
run("S.xp=xpAtLevel(50)");act('sethair','16');chk('hairstyle unlocks at its level',run("heroLook().hs")===16);
chk('look sheet lists 16 hairstyles',(run("sheetLook()").match(/data-act="sethair"/g)||[]).length===16);
chk('8 weapons and 6 armors',run("GEAR.weapon.length")===8&&run("GEAR.armor.length")===6);
chk('weapon rarity grows',run("GEAR.weapon.map(g=>g.r).join('')")==='00112334');
// питомец: перенос старых
run("S.pet={kind:'cat',xp:20,food:2,name:'Мрак',fedOn:null};S.petBox={slime:{xp:10,name:'Желе'},dragon:{xp:5}}");
chk('old pets merge into slime',run("petInfo().lvl")===petL(35)&&run("S.pet.kind")==='slime'&&run("S.pet.name")==='Желе'&&run("S.petBox")===undefined);
function petL(x){return run("petLevel("+x+")")}
chk('migration runs once',(run("petInfo()"),run("S.pet.xp"))===35);
chk('grow sheet shows 10 forms',(run("sheetGrow()").match(/class="pst/g)||[]).length===10);
chk('pet card shows level',run("petCard()").includes(' ур.'));
chk('path to 50 needs hundreds of feeds',run("petXpAt(50)")>400&&run("petXpAt(50)")<700);
chk('every level 2..50 gives a reward',[...Array(49)].every((_,i)=>run('lvlReward('+(i+2)+').length')>0));
chk('chest on empty level gives food',(run("S.pet={food:0,xp:0,kind:'slime',v2:1,name:'Ж'};S.xp=xpAtLevel(14)-1;gainXp(1,'t');S.pet.food"))===3+run('chestFood(14)'));
chk('weapon not in hero hands',!run('heroArt(50)').includes('-w'));
run("S.equip={weapon:4,armor:3};delete S.equipV;S.xp=xpAtLevel(18)");chk('level 18 keeps level and gets all gear up to 18',run("levelInfo(S.xp).L")===18&&run("equippedTier('weapon',18)")===3&&run("equippedTier('armor',18)")===2&&run("hairOk(13,18)")===true);
console.log(bad?'FAILED '+bad:'ALL OK');process.exit(bad?1:0);
