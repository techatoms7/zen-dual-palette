const assert = require("node:assert/strict");
const vm = require("node:vm");
const fs = require("node:fs");
const script = fs.readFileSync(__dirname + "/dual-palette.uc.js", "utf8");
const storage = new Map();
const prefs = {
  getStringPref: (id, fallback) => storage.get(id) ?? fallback,
  setStringPref: (id, value) => storage.set(id, value),
  addObserver() {}, removeObserver() {}
};
const theme = n => ({gradientColors: [{c:[n,2,3]}], opacity:n/100, texture:n/120, textureType:"grain"});
async function start(dark = false, privateWindow = false) {
  const a = {uuid:"a",theme:theme(1)}, b = {uuid:"b",theme:theme(2)};
  const spaces = {getActiveWorkspace:()=>a, getWorkspaces:()=>[a,b]};
  let media;
  const elements = {};
  class Element {
    style = {};
    events = {};
    set id(value) { elements[value] = this; }
    hasAttribute() { return false; }
    setAttribute(k,v) { this[k] = v; }
    append() {}
    prepend() {}
    addEventListener(name, fn) { this.events[name] = fn; }
    fire(name) { this.events[name]({target:this, preventDefault(){}, stopPropagation(){}}); }
  }
  const document = {documentElement:new Element(), createElementNS:()=>new Element(),
    getElementById:id=>elements[id] ??= new Element()};
  let scheme=2;
  const picker = {
    promiseInitialized: Promise.resolve(), _dark:dark, isPrivateWindow:privateWindow,
    panel:new Element(),
    workspaceBeingEdited:a, dots:a.theme,
    invalidateGradientCache(){},
    getGradientForWorkspace:s=>s.theme,
    onWorkspaceChange(s, skip, t) { if (!skip) this.dots = t || s.theme; },
    updateCurrentWorkspace(skip = true) {
      const s = this.workspaceBeingEdited;
      s.theme = this.dots;
      this.onWorkspaceChange(s, skip, skip ? s.theme : null);
    }
  };
  Object.setPrototypeOf(picker, {get isDarkMode(){return this._dark;}});
  const window = {location:{href:"chrome://browser/content/browser.xhtml"},
    gZenThemePicker:picker, gZenWorkspaces:spaces, document,
    matchMedia:()=>({addEventListener:(_,fn)=>media=fn}),
    addEventListener(){}, setTimeout, clearTimeout};
  await vm.runInNewContext(script,{window, Services:{prefs:{...prefs, getIntPref:()=>scheme,
    setIntPref(_,n){scheme=n;picker._dark=n===2?dark:n===0;}}},console});
  return {picker,a,b,media,elements,scheme:()=>scheme};
}
(async()=>{
  const {picker:p,a,b,media} = await start();
  const change = dark => {p._dark=dark; p.updateCurrentWorkspace();};
  const check = n => assert.equal(JSON.stringify(p.dots),JSON.stringify(theme(n)));
  p.dots=theme(20); p.updateCurrentWorkspace();
  change(true); check(1);
  p.dots=theme(70); p.updateCurrentWorkspace(false);
  change(false); check(20);
  p.workspaceBeingEdited=b; p.onWorkspaceChange(b); check(2);
  p.dots=theme(30); p.updateCurrentWorkspace(false);
  change(true); check(2);
  assert.equal(p.getGradientForWorkspace(a).opacity,.7);
  p._dark=false; media();
  await new Promise(resolve=>setTimeout(resolve,10)); check(30);
  const restart=await start(true);
  assert.equal(restart.picker.dots.opacity,.7);
  const priv=await start(true,true);
  assert.equal(priv.picker.dots.opacity,.01);
  const ui=await start(false);
  const tap=id=>ui.elements["zdp-"+id].fire("click");
  const q=ui.picker;
  q.panel.fire("popupshowing");
  tap("dark");
  assert.equal(ui.scheme(),2);
  assert.equal(q.dots.opacity,.7);
  assert.equal(q.isDarkMode,true);
  q.dots=theme(84); q.updateCurrentWorkspace();
  tap("light"); assert.equal(q.dots.opacity,.2);
  tap("dark"); assert.equal(q.dots.opacity,.84);
  q.panel.fire("popuphidden"); q.updateCurrentWorkspace(false);
  assert.equal(q.dots.opacity,.2);
  assert.equal(q.isDarkMode,false);
  assert.equal((await start(true)).picker.dots.opacity,.84);
  q.panel.fire("popupshowing");
  tap("dark"); tap("auto"); assert.equal(ui.scheme(),0);
  tap("auto"); assert.equal(ui.scheme(),2); assert.equal(q.dots.opacity,.2);
  assert.equal(ui.elements["zdp-light"]["aria-pressed"],"true");
  assert.equal(ui.elements["zdp-auto"]["aria-pressed"],"true");
  console.log("Passed: preview tabs, close restoration, manual lock, first edit, open-panel switches, opacity, texture, workspace isolation, Auto, restart and private window");
})().catch(e=>{console.error(e);process.exitCode=1});
