const fs=require("node:fs");
const source=fs.readFileSync(__dirname+"/dual-palette.uc.js","utf8");
async function check(source,log,win=false) {
  const assert=(ok,msg)=>{if(!ok) throw Error(msg);};
  const data=new Map(), observers=new Map(), elements={};
  class Element {
    style={setProperty(){}};
    events={};
    set id(value){elements[value]=this;}
    children=[];
    focus(){}
    append(...items){this.children.push(...items);}
    replaceChildren(...items){this.children=items;}
    getBoundingClientRect(){return {width:342,height:342};}
    querySelector(){return this;}
    setAttribute(k,v){this[k]=v;}
    hasAttribute(k){return k in this;}
    removeAttribute(k){delete this[k];}
    removeEventListener(k){delete this.events[k];}
    addEventListener(k,fn){this.events[k]=fn;}
    closest(){return this;}
    fire(k,target=this){this.events[k]?.({target,stopPropagation(){},stopImmediatePropagation(){},preventDefault(){}});}
  }
  const id=k=>elements["PanelUI-zen-gradient-generator-"+k];
  for(const key of ["scheme","scheme-auto","scheme-light","scheme-dark","view","color-actions"])
    elements["PanelUI-zen-gradient-generator-"+key]=new Element();
  const document={documentElement:new Element(),createElementNS:()=>new Element(),getElementById:k=>elements[k]};
  const theme=n=>({gradientColors:[{c:[n,180,90],isPrimary:true}],opacity:0.6,texture:0.2});
  const a={uuid:"a",theme:theme(12)}, b={uuid:"b",theme:theme(30)};
  const spaces={getActiveWorkspace:()=>a,getWorkspaces:()=>[a,b],saveWorkspace(){}};
  const scheme="zen.view.window.scheme", mode="zen.dual-palette.mode";
  let system=false;
  const get=(key,fallback)=>data.get(key)??fallback;
  const set=(key,value)=>{
    data.set(key,value);
    if(key===scheme) picker.updateCurrentWorkspace();
    observers.get(key)?.();
  };
  const ui="browser.theme.toolbar-theme",content="browser.theme.content-theme";
  const override="layout.css.prefers-color-scheme.content-override";
  const sync="zen.dual-palette.sync-appearance";
  const locked=new Set(), siblings=[];
  const site=()=>get(override,2)===2?get(content,2):get(override);
  const expectScheme=(value,label)=>assert(site()===value && get(ui)===value,label);
  if(win){set(override,1);set(ui,1);}
  const prefs={prefHasUserValue:k=>data.has(k),clearUserPref:k=>data.delete(k),
    prefIsLocked:k=>locked.has(k),removeObserver:k=>observers.delete(k),getBoolPref:get,setBoolPref:set,getStringPref:get,getIntPref:get,setStringPref:set,setIntPref:set,
    addObserver:(key,fn)=>observers.set(key,fn)};
  const picker={
    panel:new Element(),promiseInitialized:Promise.resolve(),
    colorHarmonies:[{type:"complementary",angles:[180]},{type:"triadic",angles:[120,240]}],
    hsbToRgb:(h,s,v)=>[v*255,s*255,h*0.7],
    getColorFromPosition:(x,y,type)=>type==="explicit-black-white"?[145,145,145]:[x%255,y%255,25],
    calculateInitialPosition:()=>({x:125,y:150}),
    workspaceBeingEdited:a,dots:a.theme,
    get isDarkMode(){return get(scheme,2)===2?system:get(scheme)===0;},
    invalidateGradientCache(){},getGradient:c=>c,getMostDominantColor:c=>c[0].c,
    shouldBeDarkMode:()=>false,toolbarTextStyles:()=>({"--toolbox-textcolor":"native"}),
    getGradientForWorkspace:s=>s.theme,
    onWorkspaceChange(s,skip,t){if(!skip)this.dots=t||s.theme;},
    updateCurrentWorkspace(skip=true){
      const s=this.workspaceBeingEdited;
      s.theme=this.dots;
      this.onWorkspaceChange(s,skip,skip?this.dots:null);
    }
  };
  const media=new Element();
  const signals={}, keys={}, timers=new Set();
  let reads=0,closes=0,renders=0;
  const nativeRender=picker.onWorkspaceChange;
  picker.onWorkspaceChange=function(...args){renders++;return nativeRender.apply(this,args);};
  const appinfo={OS:win?"WINNT":"Linux"};
  const obs={addObserver:(fn,k)=>signals[k]=fn,removeObserver:(_,k)=>delete signals[k]};
  const Components={
    interfaces:{nsIWindowsRegKey:{ROOT_KEY_CURRENT_USER:1,ACCESS_QUERY_VALUE:2}},
    classes:{"@mozilla.org/windows-registry-key;1":{createInstance:()=>({
      open(root,path,access){
        assert(root===1 && path.endsWith("Themes\\Personalize") && access===2,"read only");
        reads++;
      },
      readIntValue:k=>keys[k],close(){closes++;}
    })}}
  };
  const window={document,Components,location:{href:"chrome://browser/content/browser.xhtml"},
    gZenThemePicker:picker,gZenWorkspaces:spaces,matchMedia:()=>media,
    addEventListener:(k,fn)=>signals[k]=fn,removeEventListener: k=>delete signals[k],
    setInterval(fn){timers.add(fn);return fn;},clearInterval:fn=>timers.delete(fn),
    setTimeout:fn=>fn(),clearTimeout(){}};
  await new Function("window","Services","console","return "+source.slice(source.indexOf("(async function")))(
    window,{prefs,appinfo,obs,wm:{getEnumerator:()=>siblings}},{error:(_,error)=>{throw error;}});
  const side=key=>id("scheme").fire("click",id("scheme-"+key));
  const open=()=>picker.panel.fire("popupshowing");
  const close=()=>{picker.updateCurrentWorkspace(false);picker.panel.fire("popuphidden");};
  const test=n=>assert(picker.dots.gradientColors[0].c[0]===n,"Expected "+n);
  if(win){
    assert(!timers.size,"default has no polling");
    keys.AppsUseLightTheme=1;keys.SystemUsesLightTheme=1;
    set(mode,"auto");
    const tick=()=>timers.forEach(fn=>fn());
    const ink=()=>picker.toolbarTextStyles()["--toolbox-textcolor"];
    const color=()=>picker.getGradient(a.theme.gradientColors)[0].c[1];
    const green=color();
    expectScheme(1,"light settings and site");
    assert(get(override)===1,"website appearance explicitly light");
    assert(ink()==="#000" && timers.size===1,"light on startup");
    const before=renders;
    tick();tick();
    assert(before===renders,"stable colors do not repaint");
    keys.AppsUseLightTheme=0;
    signals["look-and-feel-changed"]();
    assert(ink()==="#fff" && color()<green && picker.isDarkMode && renders>before,"Windows dark with fixed light browser");
    expectScheme(0,"dark Settings and website with previous forced light preference");
    set(sync,false);
    assert(get(ui)===1 && get(override)===1 && !data.has(content),"restore prior preferences");
    locked.add(override);set(sync,true);
    assert(get(override)===1 && get(ui)===0,"locked preferences respected");
    locked.clear();tick();expectScheme(0,"sync resumes when unlocked");
    set(ui,1);set(content,1);tick();expectScheme(0,"recover after theme refresh");
    keys.AppsUseLightTheme=1;tick();expectScheme(1,"light settings and website");
    assert(ink()==="#000" && color()===green,"silent switcher");
    keys.SystemUsesLightTheme=0;signals.focus();
    assert(ink()==="#fff","system-only switch");
    set("zen.dual-palette.windows-source","apps");
    assert(ink()==="#000","apps override");
    set("zen.dual-palette.windows-source","system");
    assert(ink()==="#fff","system override");
    set(mode,"manual");open();
    picker.dots=theme(80);picker.updateCurrentWorkspace();
    side("light");picker.dots=theme(100);picker.updateCurrentWorkspace();
    tick();test(100);expectScheme(1,"light manual preview");
    close();test(80);expectScheme(0,"manual close follows Windows");
    // Both Windows settings dark while the browser's own Auto result is light.
    keys.AppsUseLightTheme=0;
    set("zen.dual-palette.windows-source","detect");
    system=false;
    open();side("dark");close();
    assert(get(scheme)===0 && get(override)===0 && get(ui)===0,"dark survives picker close");
    set(content,1);
    assert(site()===0,"website stays dark after a native theme rewrite");
    set(scheme,2);set(ui,1);tick();
    assert(get(scheme)===0 && get(ui)===0 && get(override)===0,"recover after delayed Auto reset");
    open();side("light");expectScheme(1,"temporary light while Windows is dark");
    close();expectScheme(0,"restore explicit Windows dark");
    set("zen.dual-palette.windows-source","system");
    keys.SystemUsesLightTheme=1;tick();test(100);
    assert(get(scheme)===1 && get(override)===1,"dark does not stick after actual OS change");
    open();side("dark");test(80);
    keys.SystemUsesLightTheme=0;tick();keys.SystemUsesLightTheme=1;tick();
    test(80);close();test(100);
    set(mode,"auto");
    set(mode,"default");
    assert(get(ui)===1 && get(override)===1,"Default returns control to Zen");
    set(mode,"auto");
    keys.SystemUsesLightTheme=0;tick();expectScheme(0,"re-enter auto");
    delete keys.SystemUsesLightTheme;delete keys.AppsUseLightTheme;
    system=true;media.fire("change");
    assert(ink()==="#fff","browser fallback");
    assert(reads>0 && reads===closes,"registry keys closed");
    assert(get(override)===1,"no Windows signal releases forced settings");
    keys.SystemUsesLightTheme=0;tick();expectScheme(0,"resume after Windows recovery");
    signals.unload();
    assert(get(override)===1 && get(ui)===1,"restore on last window close");
    assert(!timers.size && !signals.focus && !signals["look-and-feel-changed"],"cleanup");
    log("Windows switching, Zen and website appearance, preview, locked preferences, restoration and fallback passed.");
    return;
  }
  assert(picker.panel["zdp-mode"]==="default","default");
  assert(picker.getGradient(a.theme.gradientColors)===a.theme.gradientColors,"native colors");
  open();
  elements["zdp-trigger-0"].fire("click");
  assert(!elements["zdp-list-0"].hidden,"dropdown opens");
  elements["zdp-option-0-2"].fire("click");
  assert(elements["zdp-list-0"].hidden && get(mode)==="manual","dropdown selects Manual");
  picker.dots=theme(90);picker.updateCurrentWorkspace();
  side("dark");test(12);
  assert(get(scheme)===0,"dark preview");
  picker.dots=theme(40);picker.updateCurrentWorkspace();
  side("light");test(90);
  assert(get(scheme)===1,"light preview");
  side("dark");test(40);
  close();test(90);
  assert(get(scheme)===2 && a.theme.gradientColors[0].c[0]===12,"native source retained");
  system=true;media.fire("change");test(40);
  assert(picker.getGradientForWorkspace(b)===b.theme,"workspace isolation");
  set(mode,"auto");test(12);
  assert(!elements["zdp-setting-1"].hidden,"Auto contrast visible");
  const rgb=()=>picker.getGradient(a.theme.gradientColors)[0].c;
  const dark=rgb();
  assert(picker.toolbarTextStyles()["--toolbox-textcolor"]==="#fff","white text");
  set("zen.dual-palette.contrast","maximum");
  assert(rgb()[1]<dark[1],"contrast update");
  system=false;media.fire("change");
  assert(rgb()[1]>dark[1] && picker.toolbarTextStyles()["--toolbox-textcolor"]==="#000","black text");
  assert(a.theme.gradientColors[0].c[0]===12,"no color drift");
  set(mode,"manual");test(90);
  set(mode,"default");test(12);
  assert(picker.toolbarTextStyles()["--toolbox-textcolor"]==="native","native foreground");
  open();
  const click=k=>elements["zdp-"+k].fire("click");
  const favorites=elements["zdp-favorites"];
  const counts=new Set();
  for(let i=0;i<100;i++){
    click("wand");
    const colors=a.theme.gradientColors;
    counts.add(colors.length);
    assert(colors.length>=2 && colors.length<=6,"wand count");
    assert(colors.every(d=>d.c.length===3 && d.c.every(x=>Number.isFinite(x)&&x>=0&&x<=255)),"valid RGB");
    assert(colors.every(d=>Math.hypot(d.position.x-171,d.position.y-171)<171),"dot boundaries");
  }
  const labels=new Set();
  for(let i=0;i<6;i++){
    click("palette");
    labels.add(elements["zdp-palette"].title);
  }
  assert(labels.size===6,"all palettes");
  const first=JSON.stringify(a.theme);
  click("heart");
  assert(favorites.children.length===1 && elements["zdp-heart"]["aria-pressed"]==="true","add favorite");
  click("palette");click("heart");
  assert(favorites.children.length===2,"two favorites");
  favorites.children[1].fire("click");
  assert(JSON.stringify(a.theme)===first,"restore complete gradient");
  click("heart");
  assert(favorites.children.length===1,"toggle saved favorite");
  favorites.children[0].fire("contextmenu");
  assert(favorites.hidden,"remove last favorite");
  set("zen.dual-palette.invert",true);
  const seed=[{c:[20,80,30]}];
  const reflected=picker.getGradient(seed);
  assert(reflected[0].c.join()==="175,235,185","lightness inversion");
  assert(seed[0].c[0]===20,"source unchanged");
  system=true;media.fire("change");
  assert(picker.getGradient(seed)[0].c[0]===20,"dark color preserved");
  window.gZenPickerMods={};
  media.fire("change");
  assert(elements["zdp-tools"].hidden&&elements["zdp-wand"].hidden,"no duplicate controls");
  log("Generator, palettes, favorites, inversion and companion detection passed.");
  log("Mode switching, manual close, workspace isolation and Auto passed.");
}
const colors=source.slice(source.indexOf("  const targets ="),source.indexOf("  // Keep source colors"));
new Function("console",colors+"\n"+"for (const level of Object.keys(targets)) {\n  for (const dark of [false,true]) {\n    let minimum=Infinity;\n    for(let r=0;r<=255;r+=17)for(let g=0;g<=255;g+=17)for(let b=0;b<=255;b+=17){\n      const rgb=convert([r,g,b],dark,level);\n      const l=luminance(rgb);\n      const ratio=dark ? 1.05/(l+.05) : (l+.05)/.05;\n      if(!(ratio>=targets[level])) throw Error([r,g,b,level,dark,ratio]);\n      minimum=Math.min(minimum,ratio);\n    }\n    console.log(level,dark?\"dark\":\"light\",minimum.toFixed(2),convert(\"#90ee90\",dark,level),convert(\"#063300\",dark,level));\n  }\n}")(console);
Promise.all([check(source,console.log),check(source,console.log,true)]).catch(error=>{console.error(error);process.exitCode=1;});
