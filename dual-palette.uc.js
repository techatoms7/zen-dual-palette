// ==UserScript==
// @name Zen Dual Palette
// @version 0.3.0
// @include chrome://browser/content/browser.xhtml
// ==/UserScript==
(async function () {
  "use strict";
  const w = window, doc = w.document;
  if (w.location.href !== "chrome://browser/content/browser.xhtml") return;
  for (let i=0; !w.gZenThemePicker && !w.closed && i<120; i++)
    await new Promise(resolve => w.setTimeout(resolve,250));
  const p=w.gZenThemePicker, spaces=w.gZenWorkspaces;
  if (!p?.promiseInitialized || p.isPrivateWindow) return;
  await p.promiseInitialized;
  const panel=p.panel, root=doc.documentElement;
  const id = part => doc.getElementById("PanelUI-zen-gradient-generator-"+part);
  const group=id("scheme"), view=id("view");
  if (!group || !view || w.closed || panel.hasAttribute("zdp-mode")) return;
  const pref=Services.prefs, scheme="zen.view.window.scheme";
  const modeKey="zen.dual-palette.mode", contrastKey="zen.dual-palette.contrast";
  const schema=[
    {
      "property": "zen.dual-palette.mode",
      "label": "Theme palette",
      "type": "dropdown",
      "defaultValue": "default",
      "options": [
        {
          "label": "Default Zen Theme Palette",
          "value": "default"
        },
        {
          "label": "Auto Light/Dark theme",
          "value": "auto"
        },
        {
          "label": "Manual Light/Dark theme",
          "value": "manual"
        }
      ]
    },
    {
      "property": "zen.dual-palette.contrast",
      "label": "Auto contrast",
      "type": "dropdown",
      "defaultValue": "balanced",
      "options": [
        {
          "label": "Soft",
          "value": "soft"
        },
        {
          "label": "Balanced",
          "value": "balanced"
        },
        {
          "label": "High",
          "value": "high"
        },
        {
          "label": "Maximum",
          "value": "maximum"
        }
      ]
    }
  ];
  const get = item => {
    const value = pref.getStringPref(item.property,item.defaultValue);
    return item.options.some(o=>o.value===value) ? value : item.defaultValue;
  };
  let mode=get(schema[0]), level=get(schema[1]);
  const original={};
  for (const key of ["updateCurrentWorkspace","onWorkspaceChange","getGradientForWorkspace",
    "getGradient","getMostDominantColor","shouldBeDarkMode","toolbarTextStyles"]) {
    if (typeof p[key]!=="function") return;
    original[key]=p[key].bind(p);
  }
  const targets = {soft:5, balanced:7, high:10, maximum:14};
  function luminance(rgb) {
    return rgb.reduce((sum, channel, i) => {
      const x = channel / 255;
      return sum + [0.2126,0.7152,0.0722][i] *
        (x <= 0.04045 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4);
    }, 0);
  }
  function convert(c, dark, level) {
    if (typeof c==="string" && /^rgba?\(/i.test(c)) {
      const values=c.match(/[\d.]+/g)?.map(Number);
      if(values?.length>=3) return "rgb("+convert(values.slice(0,3),dark,level).join(",")+")";
    }
    const hex = typeof c === "string";
    if (hex && !/^#(?:[0-9a-f]{3,4}|[0-9a-f]{6}|[0-9a-f]{8})$/i.test(c)) return c;
    const raw = hex ? c.slice(1) : "";
    const expanded = raw.length <= 4 ? raw.replace(/./g,"$&$&") : raw;
    const rgb = hex ? expanded.slice(0,6).match(/../g).map(x=>parseInt(x,16)) : c;
    if (!Array.isArray(rgb) || rgb.length < 3) return c;
    const ratio = targets[level] || 7;
    const boundary = dark ? 1.05 / ratio - 0.05 : ratio * 0.05 - 0.05;
    // A small luminance range preserves differences between stops of the same hue.
    const y = luminance(rgb.slice(0,3));
    const goal = dark ? boundary * (0.49 + 0.49*y) : boundary + (1-boundary)*(0.24+0.47*y);
    let base = rgb.slice(0,3);
    const peak = Math.max(...base);
    if (peak && y < goal) {
      // Raise value before tinting toward white to preserve saturated hues.
      base = base.map(v=>Math.round(255*v/peak));
    }
    const up = luminance(base) < goal;
    const mix = t => base.map(v => Math.round(v*(1-t)+(up?255:0)*t));
    let lo = 0, hi = 1;
    for (let i=0; i<14; i++) {
      const t = (lo+hi)/2;
      if ((luminance(mix(t)) < goal) === up) lo=t;
      else hi=t;
    }
    const result = mix(dark === up ? lo : hi);
    return hex ? "#" + result.map(v=>v.toString(16).padStart(2,"0")).join("") + expanded.slice(6)
               : result.concat(rgb.slice(3));
  }
  // Keep source colors in the native picker. Only change copies for painting,
  // so repeated Auto switches and contrast adjustments never compound.
  const swatches = colors => mode!=="auto" || !Array.isArray(colors) ? colors :
    colors.map(dot=>({...dot,c:convert(dot.c,p.isDarkMode,level)}));
  for(const key of ["getGradient","getMostDominantColor"])
    p[key]=(colors,...args)=>original[key](swatches(colors),...args);
  p.shouldBeDarkMode=(...args)=>mode==="auto" ? p.isDarkMode : original.shouldBeDarkMode(...args);
  p.toolbarTextStyles=(...args)=>{
    const styles=original.toolbarTextStyles(...args);
    if(mode!=="auto") return styles;
    const ink=p.isDarkMode?"#fff":"#000";
    return {...styles,"--toolbox-textcolor":ink};
  };

  const html=tag=>doc.createElementNS("http://www.w3.org/1999/xhtml",tag);
  const css=html("style");
  css.textContent=`
    #zdp-tools:not([hidden]) {
      display:grid;grid-template-columns:minmax(0,1fr) 46px 32px;align-items:center;
      gap:14px;margin:0 10px 4px;
    }
    #zdp-tools[hidden] {display:none!important}
    #zdp-tools > input {
      appearance:none;min-width:0;width:100%;height:32px;background:transparent;
      cursor:ew-resize;
    }
    #zdp-tools > input::-moz-range-track {
      background:linear-gradient(90deg,#18181c,#898990,#fafafa);
      height:6px;border-radius:9px;box-shadow:0 0 0 1px #89899055;
    }
    #zdp-tools > input::-moz-range-thumb {
      width:9px;height:28px;background:currentColor;border-radius:7px;border:1px solid #8887;
    }
    #zdp-tools button {
      appearance:none;border:none;background:transparent;color:inherit;font-size:23px;
      border-radius:9px;padding:0;cursor:pointer;
    }
    #zdp-tools button:hover {background:color-mix(in srgb,currentColor 10%,transparent)}
    #zdp-dial {
      position:relative;border:2px dotted color-mix(in srgb,currentColor 45%,transparent);
      width:39px;height:39px;border-radius:50%;
    }
    #zdp-dial::before {
      content:"";position:absolute;inset:0;border-radius:50%;
      background:radial-gradient(circle at 50% 10%,currentColor 3px,transparent 3.5px);
      transform:rotate(var(--angle));pointer-events:none;
    }
    #zdp-dial input {position:absolute;inset:0;opacity:0;cursor:ew-resize;width:100%;margin:0}
    #zdp-dial:focus-within {outline:2px solid AccentColor}
    #PanelUI-zen-gradient-generator[zdp-mode="auto"] :is(
      #PanelUI-zen-gradient-generator-scheme-light,#PanelUI-zen-gradient-generator-scheme-dark),
    #PanelUI-zen-gradient-generator[zdp-mode="manual"] #PanelUI-zen-gradient-generator-scheme-auto,
    #PanelUI-zen-gradient-generator:not([zdp-mode="auto"]) #zdp-contrast {display:none!important}
    #PanelUI-zen-gradient-generator[zdp-mode] #zdp-options {
      display:flex;align-items:center;gap:6px;padding:4px 2px;
      border-top:1px solid color-mix(in srgb,currentColor 12%,transparent);
    }
    #zdp-options select {
      min-width:0;flex:auto;font:inherit;font-size:12px;color:inherit;
      padding:5px 6px;background:color-mix(in srgb,currentColor 7%,transparent);
      border:1px solid color-mix(in srgb,currentColor 12%,transparent);border-radius:8px;
    }
    #zdp-options option {background:Canvas;color:CanvasText}
    #PanelUI-zen-gradient-generator[zdp-mode] .zen-theme-picker-gradient {
      border-radius:13px;box-shadow:inset 0 0 0 1px color-mix(in srgb,currentColor 10%,transparent);
    }
    #PanelUI-zen-gradient-generator[zdp-mode] #PanelUI-zen-gradient-generator-scheme {
      gap:6px;justify-content:center;top:12px;
    }
    #PanelUI-zen-gradient-generator[zdp-mode] #PanelUI-zen-gradient-generator-scheme button {
      border-radius:9px!important;
    }
    #PanelUI-zen-gradient-generator[zdp-mode] #PanelUI-zen-gradient-generator-scheme button[aria-pressed=true] {
      background:color-mix(in srgb,currentColor 16%,transparent)!important;
    }
    :root[zdp-ink] :is(#navigator-toolbox,#TabsToolbar,#zen-appcontent-navbar-container) {
      --toolbar-color:var(--zdp-fg)!important;
      --toolbarbutton-icon-fill:var(--zdp-fg)!important;
      --lwt-text-color:var(--zdp-fg)!important;
      --tab-selected-textcolor:var(--zdp-fg)!important;
      --toolbarbutton-icon-fill-opacity:1!important;
    }
    :root[zdp-ink="light"] {--zdp-fg:#000}
    :root[zdp-ink="dark"] {--zdp-fg:#fff}
  `;
  root.append(css);
  const row=html("div");
  row.id="zdp-options";
  const inputs=schema.map((item,i)=>{
    const select=html("select");
    select.id=i?"zdp-contrast":"zdp-choice";
    select.title=item.label;
    select.setAttribute("aria-label",item.label);
    for(const option of item.options){
      const el=html("option");
      el.value=option.value;
      el.textContent=i?"Contrast: "+option.label:option.label;
      select.append(el);
    }
    select.addEventListener("change",()=>pref.setStringPref(item.property,select.value));
    row.append(select);
    return select;
  });
  // Standalone tools. Defer to BetterZenGradientPicker when its controls exist.
  const extras=html("div");
  extras.id="zdp-tools";
  const light=html("input"), dial=html("input"), heart=html("button");
  const range=(el,label,min,max)=>{
    el.type="range";
    el.min=min;
    el.max=max;
    el.value=0;
    el.setAttribute("aria-label",label);
    el.title=label;
  };
  range(light,"Lightness",-100,100);
  range(dial,"Gradient angle",0,359);
  heart.type="button";
  heart.textContent="♡";
  heart.title="Save palette. Click again to restore. Shift-click to replace.";
  heart.setAttribute("aria-label",heart.title);
  const knob=html("div");
  knob.id="zdp-dial";
  knob.append(dial);
  extras.append(light,knob,heart);
  view.append(extras);
  let originals=null;
  let previewSpace=null;
  const extraKey=kind=>"zen.dual-palette."+kind+"."+
    (previewSpace||p.workspaceBeingEdited)?.uuid+"."+(mode==="manual"?shown:"shared");
  const companion=()=>!!(w.gZenPickerMods || doc.getElementById("zen-picker-secondary-row"));
  function refreshTools(){
    extras.hidden=companion();
    originals=null;
    light.value=0;
    if(extras.hidden) return;
    dial.value=pref.getIntPref(extraKey("angle"),135);
    knob.style.setProperty("--angle",dial.value+"deg");
    heart.textContent=pref.getStringPref(extraKey("favorite"),"")?"♥":"♡";
  }
  function angle(gradient){
    if(companion() || typeof gradient!=="string") return gradient;
    const value=pref.getIntPref(extraKey("angle"),-1);
    return value<0 ? gradient : gradient.replace("var(--zen-gradient-base-angle)",value+"deg")
      .replace(/linear-gradient\(-?[0-9.]+deg,/, "linear-gradient("+value+"deg,");
  }
  const paint=p.getGradient;
  p.getGradient=(...args)=>angle(paint(...args));
  function rotate(value){
    dial.value=(value+360)%360;
    knob.style.setProperty("--angle",dial.value+"deg");
    pref.setIntPref(extraKey("angle"),Number(dial.value));
    const s=p.workspaceBeingEdited;
    p.invalidateGradientCache(s.uuid);
    original.onWorkspaceChange(s,true,mode==="manual"?pair(s)?.[shown]||s.theme:s.theme);
  }
  dial.addEventListener("input",()=>rotate(Number(dial.value)));
  knob.addEventListener("wheel",e=>{
    e.preventDefault();
    rotate(Number(dial.value)+Math.sign(e.deltaY)*5);
  },{passive:false});
  knob.addEventListener("dblclick",()=>rotate(135));
  function resetLight(){
    originals=null;
    light.value=0;
  }
  panel.addEventListener("pointerdown",e=>{
    if(e.target!==light && !extras.contains(e.target)) resetLight();
  },true);
  light.addEventListener("input",()=>{
    const prop="--zen-theme-picker-dot-color";
    if(!originals) originals=Array.from(panel.querySelectorAll(".zen-theme-picker-dot:not(.custom)"),
      dot=>[dot,dot.style.getPropertyValue(prop).match(/\d+/g)?.map(Number)]);
    const amount=Number(light.value)/100;
    for(const [dot,rgb] of originals){
      if(!dot.isConnected || !rgb) continue;
      const adjusted=rgb.slice(0,3).map(v=>Math.round(v*(1-Math.abs(amount))+Math.max(0,amount)*255));
      dot.style.setProperty(prop,"rgb("+adjusted.join(",")+")");
    }
    p.updateCurrentWorkspace();
  });
  heart.addEventListener("click",e=>{
    e.preventDefault();
    const s=p.workspaceBeingEdited;
    const key=extraKey("favorite");
    const saved=pref.getStringPref(key,"");
    if(!saved || e.shiftKey){
      const theme=mode==="manual"?pair(s)?.[shown]||s.theme:s.theme;
      pref.setStringPref(key,JSON.stringify(theme));
    }else{
      const theme=JSON.parse(saved);
      if(!Array.isArray(theme?.gradientColors)) return;
      if(mode==="manual") {
        if(!pair(s)) save(s,s.theme,true);
        save(s,theme,true);
      }
      else {s.theme=theme;spaces.saveWorkspace(s);}
      p.onWorkspaceChange(s);
    }
    refreshTools();
  });
  view.append(row);
  const side=()=>p.isDarkMode?"dark":"light";
  let shown=side(), open=false, busy=false, editing=false;
  let pending=null, timer;
  const keyFor=s=>"zen.dual-palette.v1."+s.uuid;
  function pair(s) {
    if(!s?.uuid) return null;
    if(pending?.uuid===s.uuid) return pending.data;
    try {
      const data=JSON.parse(pref.getStringPref(keyFor(s),"null"));
      if(["light","dark"].every(k=>Array.isArray(data?.[k]?.gradientColors))) return data;
    } catch(error){console.warn("Dual Palette",error);}
    return null;
  }
  function flush(){
    w.clearTimeout(timer);
    if(!pending) return;
    pref.setStringPref(keyFor(pending),JSON.stringify(pending.data));
    pending=null;
  }
  function save(s,theme,now){
    if(!s?.uuid || !Array.isArray(theme?.gradientColors)) return;
    if(pending && pending.uuid!==s.uuid) flush();
    const data=pair(s)||{light:theme,dark:theme};
    data[shown]=theme;
    pending={uuid:s.uuid,data};
    w.clearTimeout(timer);
    if(now) flush();
    else timer=w.setTimeout(flush,180);
  }
  function sync(){
    refreshTools();
    panel.setAttribute("zdp-mode",mode);
    inputs[0].value=mode;
    inputs[1].value=level;
    if(mode==="auto") root.setAttribute("zdp-ink",side());
    else root.removeAttribute("zdp-ink");
    for(const name of ["auto","light","dark"]){
      const selected=mode==="manual"?shown:pref.getIntPref(scheme,2)===2?"auto":side();
      id("scheme-"+name)?.setAttribute("aria-pressed",String(name===selected));
    }
  }
  function draw(force=false){
    if(busy || (!force && shown===side())) return;
    busy=true;
    try {
      flush();
      shown=side();
      sync();
      for(const s of spaces.getWorkspaces()) p.invalidateGradientCache(s.uuid);
      const active=spaces.getActiveWorkspace(), target=p.workspaceBeingEdited;
      if(active) p.onWorkspaceChange(active);
      if(open && target && target.uuid!==active?.uuid) p.onWorkspaceChange(target);
    } finally {busy=false;}
  }
  function setScheme(value){
    if(pref.getIntPref(scheme,2)!==value) pref.setIntPref(scheme,value);
  }
  p.onWorkspaceChange=function(s,skip=false,theme=null){
    if(mode!=="manual") return original.onWorkspaceChange(s,skip,theme);
    if(editing) save(s,theme||s.theme,!skip);
    if(open && theme && !editing && !busy && s?.uuid===p.workspaceBeingEdited?.uuid) {
      if(!pair(s)) save(s,s.theme,true);
      save(s,theme,!skip);
    }
    const selected=theme||pair(s)?.[shown];
    if(selected && !skip) p.invalidateGradientCache(s.uuid);
    return original.onWorkspaceChange(s,skip,selected||null);
  };
  p.getGradientForWorkspace=function(s,...args){
    const theme=mode==="manual" && pair(s)?.[shown];
    const prior=previewSpace;
    previewSpace=s;
    try {return original.getGradientForWorkspace(theme?{uuid:s.uuid,theme}:s,...args);}
    finally {previewSpace=prior;}
  };
  p.updateCurrentWorkspace=function(skip=true){
    if(mode==="default") return original.updateCurrentWorkspace(skip);
    if(busy) return;
    if(shown!==side()){draw();return;}
    if(mode==="auto") return original.updateCurrentWorkspace(skip);
    const s=p.workspaceBeingEdited;
    if(!open || !s?.uuid) return;
    if(!pair(s)) save(s,s.theme,true);
    editing=true;
    const source=s.theme;
    try {
      // Store Manual edits separately and leave Zen’s one native theme intact.
      const result=original.updateCurrentWorkspace(true);
      if(!skip){flush();this.updated=false;}
      return result;
    } finally {s.theme=source;editing=false;}
  };
  group.addEventListener("click",event=>{
    if(mode==="default") return;
    const button=event.target.closest(".subviewbutton");
    if(!button) return;
    event.stopImmediatePropagation();
    event.preventDefault();
    if(mode==="auto") setScheme(2);
    else if(open){
      if(button===id("scheme-light")) setScheme(1);
      if(button===id("scheme-dark")) setScheme(0);
    }
    draw(true);
  },true);
  panel.addEventListener("popupshowing",event=>{
    if(event.target!==panel) return;
    open=true;
    if(mode!=="default") setScheme(2);
    draw();
    sync();
  },true);
  // Run after Zen's own popuphidden handler serializes the outgoing dots.
  panel.addEventListener("popuphidden",event=>{
    if(event.target!==panel) return;
    open=false;
    flush();
    if(mode!=="default"){setScheme(2);draw(true);}
  });
  function settings(){
    flush();
    const previous=mode;
    mode=get(schema[0]);
    level=get(schema[1]);
    if(previous!==mode && (previous==="manual" || mode!=="default")) setScheme(2);
    draw(true);
  }
  const media=w.matchMedia("(prefers-color-scheme: dark)");
  function changed(){
    w.setTimeout(()=>{
      if(w.closed) return;
      if(mode!=="default"){if(mode==="auto") setScheme(2);draw();}
      sync();
    },0);
  }
  for(const key of [modeKey,contrastKey]) pref.addObserver(key,settings);
  pref.addObserver(scheme,changed);
  media.addEventListener("change",changed);
  w.addEventListener("unload",()=>{
    pref.removeObserver(scheme,changed);
    for(const key of [modeKey,contrastKey]) pref.removeObserver(key,settings);
    media.removeEventListener("change",changed);
    flush();
    if(open && mode==="manual") setScheme(2);
  },{once:true});
  if(mode!=="default") setScheme(2);
  sync();
  if(mode!=="default") draw(true);
})().catch(error=>console.error("Zen Dual Palette",error));
