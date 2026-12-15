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
  const picker = {
    promiseInitialized: Promise.resolve(), isDarkMode:dark, isPrivateWindow:privateWindow,
    panel:{hasAttribute:()=>false,setAttribute(){}},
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
  const window = {location:{href:"chrome://browser/content/browser.xhtml"},
    gZenThemePicker:picker, gZenWorkspaces:spaces, document:{getElementById(){}},
    matchMedia:()=>({addEventListener:(_,fn)=>media=fn}),
    addEventListener(){}, setTimeout, clearTimeout};
  await vm.runInNewContext(script,{window, Services:{prefs},console});
  return {picker,a,b,media};
}
(async()=>{
  const {picker:p,a,b,media} = await start();
  const change = dark => {p.isDarkMode=dark; p.updateCurrentWorkspace();};
  const check = n => assert.equal(JSON.stringify(p.dots),JSON.stringify(theme(n)));
  p.dots=theme(20); p.updateCurrentWorkspace();
  change(true); check(1);
  p.dots=theme(70); p.updateCurrentWorkspace(false);
  change(false); check(20);
  p.workspaceBeingEdited=b; p.onWorkspaceChange(b); check(2);
  p.dots=theme(30); p.updateCurrentWorkspace(false);
  change(true); check(2);
  assert.equal(p.getGradientForWorkspace(a).opacity,.7);
  p.isDarkMode=false; media();
  await new Promise(resolve=>setTimeout(resolve,10)); check(30);
  const restart=await start(true);
  assert.equal(restart.picker.dots.opacity,.7);
  const priv=await start(true,true);
  assert.equal(priv.picker.dots.opacity,.01);
  console.log("Passed: first edit, open-panel switches, opacity, texture, workspace isolation, Auto, restart and private window");
})().catch(e=>{console.error(e);process.exitCode=1});
