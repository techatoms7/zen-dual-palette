const fs=require("node:fs");
const source=fs.readFileSync(__dirname+"/dual-palette.uc.js","utf8");
async function check(source,log) {
  const assert=(ok,msg)=>{if(!ok) throw Error(msg);};
  const data=new Map(), observers=new Map(), elements={};
  class Element {
    style={setProperty(){}};
    events={};
    set id(value){elements[value]=this;}
    append(){}
    setAttribute(k,v){this[k]=v;}
    hasAttribute(k){return k in this;}
    removeAttribute(k){delete this[k];}
    addEventListener(k,fn){this.events[k]=fn;}
    closest(){return this;}
    fire(k,target=this){this.events[k]?.({target,stopImmediatePropagation(){},preventDefault(){}});}
  }
  const id=k=>elements["PanelUI-zen-gradient-generator-"+k];
  for(const key of ["scheme","scheme-auto","scheme-light","scheme-dark","view"])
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
  const prefs={getStringPref:get,getIntPref:get,setStringPref:set,setIntPref:set,
    addObserver:(key,fn)=>observers.set(key,fn)};
  const picker={
    panel:new Element(),promiseInitialized:Promise.resolve(),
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
  const window={document,location:{href:"chrome://browser/content/browser.xhtml"},
    gZenThemePicker:picker,gZenWorkspaces:spaces,matchMedia:()=>media,
    addEventListener(){},setTimeout:fn=>fn(),clearTimeout(){}};
  await new Function("window","Services","console","return "+source.slice(source.indexOf("(async function")))(
    window,{prefs},{error:(_,error)=>{throw error;}});
  const side=key=>id("scheme").fire("click",id("scheme-"+key));
  const open=()=>picker.panel.fire("popupshowing");
  const close=()=>{picker.updateCurrentWorkspace(false);picker.panel.fire("popuphidden");};
  const test=n=>assert(picker.dots.gradientColors[0].c[0]===n,"Expected "+n);
  assert(picker.panel["zdp-mode"]==="default","default");
  assert(picker.getGradient(a.theme.gradientColors)===a.theme.gradientColors,"native colors");
  open();
  set(mode,"manual");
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
  log("Mode switching, manual close, workspace isolation and Auto passed.");
}
const colors=source.slice(source.indexOf("  const targets ="),source.indexOf("  // Keep source colors"));
new Function("console",colors+"\n"+"for (const level of Object.keys(targets)) {\n  for (const dark of [false,true]) {\n    let minimum=Infinity;\n    for(let r=0;r<=255;r+=17)for(let g=0;g<=255;g+=17)for(let b=0;b<=255;b+=17){\n      const rgb=convert([r,g,b],dark,level);\n      const l=luminance(rgb);\n      const ratio=dark ? 1.05/(l+.05) : (l+.05)/.05;\n      if(!(ratio>=targets[level])) throw Error([r,g,b,level,dark,ratio]);\n      minimum=Math.min(minimum,ratio);\n    }\n    console.log(level,dark?\"dark\":\"light\",minimum.toFixed(2),convert(\"#90ee90\",dark,level),convert(\"#063300\",dark,level));\n  }\n}")(console);
check(source,console.log).catch(error=>{console.error(error);process.exitCode=1;});
