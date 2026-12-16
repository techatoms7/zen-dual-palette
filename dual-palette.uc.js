// ==UserScript==
// @name Zen Dual Palette
// @version 0.4.3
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
  function reflect(color,dark){
    const hex=typeof color==="string" && /^#[a-f0-9]{6}([a-f0-9]{2})?$/i.test(color);
    const rgb=hex?color.slice(1,7).match(/../g).map(x=>parseInt(x,16)):color;
    if(!Array.isArray(rgb) || rgb.length<3) return color;
    const channels=rgb.slice(0,3);
    const sum=Math.max(...channels)+Math.min(...channels);
    if(dark ? sum<=255 : sum>=255) return color;
    const result=channels.map(v=>v+255-sum);
    return hex?"#"+result.map(v=>v.toString(16).padStart(2,"0")).join("")+color.slice(7)
      :result.concat(rgb.slice(3));
  }
  const swatches = colors => {
    if(!Array.isArray(colors)) return colors;
    if(mode==="auto") return colors.map(dot=>({...dot,c:convert(dot.c,darkNow(),level)}));
    if(mode==="default" && !companion() && pref.getBoolPref(inversionKey,false))
      return colors.map(dot=>({...dot,c:reflect(dot.c,darkNow())}));
    return colors;
  };
  for(const key of ["getGradient","getMostDominantColor"])
    p[key]=(colors,...args)=>original[key](swatches(colors),...args);
  p.shouldBeDarkMode=(...args)=>mode==="auto" ? darkNow() : original.shouldBeDarkMode(...args);
  p.toolbarTextStyles=(...args)=>{
    const styles=original.toolbarTextStyles(...args);
    if(mode!=="auto") return styles;
    const ink=darkNow()?"#fff":"#000";
    return {...styles,"--toolbox-textcolor":ink};
  };

  const html=tag=>doc.createElementNS("http://www.w3.org/1999/xhtml",tag);
  const css=html("style");
  css.textContent=`
    #PanelUI-zen-gradient-generator :is(#zdp-wand,#zdp-palette,#zdp-heart) {
      display:grid;place-items:center;appearance:none;width:30px;height:30px;
      min-width:30px;min-height:30px;border:0;margin:0;padding:0;border-radius:8px;
      color:var(--zen-spaces-theme-picker-button-color,currentColor);background:none;cursor:pointer;
    }
    #PanelUI-zen-gradient-generator :is(#zdp-wand,#zdp-palette,#zdp-heart):hover {
      background:color-mix(in srgb,currentColor 10%,transparent);
    }
    #PanelUI-zen-gradient-generator :is(#zdp-wand,#zdp-palette,#zdp-heart):disabled {opacity:.35;cursor:default}
    #PanelUI-zen-gradient-generator [id^="zdp-"][hidden] {display:none!important}
    #zdp-wand {position:absolute;top:15px;left:15px;z-index:5}
    :is(#zdp-wand,#zdp-palette,#zdp-heart) svg {
      pointer-events:none;width:18px;height:18px;fill:none;stroke:currentColor;
      stroke-width:2.1;stroke-linecap:round;stroke-linejoin:round;
    }
    #zdp-heart[aria-pressed=true] svg {fill:#ed4461;stroke:#ed4461}
    #zdp-notice:not(:empty) {
      position:absolute;left:50%;bottom:57px;transform:translateX(-50%);z-index:6;
      color:white;background:#17171ce0;font:500 12px system-ui;border-radius:20px;
      padding:6px 12px;white-space:nowrap;pointer-events:none;
    }
    #zdp-favorites {
      display:flex;padding:3px 10px;gap:12px;overflow-x:auto;scrollbar-width:thin;
      max-width:calc(var(--panel-width) - 24px);box-sizing:border-box;
    }
    #zdp-favorites button {
      appearance:none;cursor:pointer;border-radius:50%;width:27px;height:27px;
      min-width:27px;flex:none;border:1px solid #80808044;padding:0;margin:0;
    }
    #zdp-favorites button:hover {outline:2px solid currentColor;outline-offset:1px}
    #zdp-options {
      display:flex;gap:7px;position:relative;z-index:90;margin:0 2px 2px;
      --glass-edge:light-dark(#ffffffc9,#ffffff2b);
      --glass-fill:light-dark(#f9faff99,#292b33a6);
      --glass-ink:light-dark(#171820,#f5f5f9);
      --glass-hover:light-dark(#24253913,#ffffff19);
    }
    #zdp-options > div {position:relative;min-width:0;flex:1 1 0}
    #zdp-options #zdp-setting-1 {flex:0 0 146px}
    #zdp-options [aria-haspopup] {white-space:nowrap}
    #zdp-options:has(#zdp-setting-1:not([hidden])) button {font-size:11.5px}
    #zdp-options button {
      display:flex;align-items:center;justify-content:space-between;
      appearance:none;width:100%;text-align:start;min-width:0;cursor:pointer;
      background:transparent;color:var(--glass-ink);font:500 12px system-ui;
      border:0;border-radius:8px;min-height:30px;margin:0;padding:5px 9px;
      gap:5px;box-sizing:border-box;
    }
    #zdp-options [aria-haspopup], #zdp-options [role=listbox] {
      background:var(--glass-fill);border:1px solid var(--glass-edge);
      backdrop-filter:blur(22px) saturate(155%);border-radius:11px;
      box-shadow:inset 0 1px 0 #ffffff17,0 1px 4px #00000012;
    }
    #zdp-options [aria-haspopup]::after {
      content:"";flex:none;width:6px;height:6px;margin:-3px 2px 0 0;
      border:solid currentColor;border-width:0 1.6px 1.6px 0;
      transform:rotate(45deg);opacity:.75;
    }
    #zdp-options [aria-expanded=true]::after {transform:rotate(225deg);margin-top:3px}
    #zdp-options [role=listbox] {
      position:absolute;bottom:calc(100% + 6px);inset-inline:0;z-index:10;
      padding:4px;box-shadow:0 6px 22px #0003,inset 0 1px 0 #ffffff24;
      background:light-dark(#fafafcca,#23242acc);
    }
    #zdp-options button:hover,#zdp-options [aria-selected=true] {
      background-color:var(--glass-hover);
    }
    #zdp-options [aria-haspopup]:hover {background-color:light-dark(#ffffffb3,#34343cc7)}
    #zdp-options button:focus-visible {outline:2px solid AccentColor;outline-offset:-2px}
    #zdp-options [aria-selected=true]::after {content:"✓";font-weight:bold}
    @media (prefers-reduced-transparency: reduce), (forced-colors: active) {
      #zdp-options [aria-haspopup],#zdp-options [role=listbox] {
        backdrop-filter:none;background:Canvas;color:CanvasText;border-color:GrayText;
      }
    }
    @supports not (backdrop-filter:blur(1px)) {
      #zdp-options [aria-haspopup],#zdp-options [role=listbox] {background:light-dark(#fafafc,#23242a)}
    }
    #zdp-tools {display:flex;align-items:center;gap:24px;padding:0 10px 8px}
    #zdp-wave {position:relative;flex:1;display:flex;align-items:center;height:40px}
    #zdp-wave::before {
      content:"";position:absolute;inset:0;background:currentColor;opacity:.54;
      mask:url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='40' height='30'%3E%3Cpath d='M-10 15Q0 -5 10 15T30 15T50 15' stroke='black' stroke-width='5' fill='none'/%3E%3C/svg%3E") repeat-x left center;
      pointer-events:none;
    }
    #zdp-lightness {appearance:none;width:100%;min-width:0;height:36px;margin:0;background:none;position:relative;cursor:ew-resize}
    #zdp-lightness::-moz-range-track {background:none}
    #zdp-lightness::-moz-range-thumb {width:13px;height:36px;border:0;border-radius:10px;background:currentColor}
    #zdp-wave:has(:disabled) {opacity:.35}
    #zdp-dial {
      position:relative;box-sizing:border-box;width:var(--zen-spaces-texture-wrapper-size,55px);
      aspect-ratio:1;border:5px solid color-mix(in srgb,currentColor 12%,transparent);border-radius:50%;
    }
    #zdp-dial::before {
      content:"";position:absolute;inset:-9px;transform:rotate(var(--angle));pointer-events:none;
      background:linear-gradient(currentColor,currentColor) no-repeat center top / 5px 13px;
    }
    #zdp-dial input {position:absolute;inset:0;opacity:0;cursor:grab;width:100%;margin:0;touch-action:none}
    #zdp-dial:focus-within {outline:2px solid AccentColor}
    #PanelUI-zen-gradient-generator[zdp-mode] #PanelUI-zen-gradient-generator-color-actions {gap:clamp(8px,1.6vw,21px)}
    #PanelUI-zen-gradient-generator[zdp-mode] #PanelUI-zen-gradient-generator-scheme {gap:20px;top:15px}
    #PanelUI-zen-gradient-generator[zdp-mode] #PanelUI-zen-gradient-generator-scheme button[aria-pressed=true] {
      background:color-mix(in srgb,currentColor 12%,transparent)!important;border-radius:9px!important;
    }
    #PanelUI-zen-gradient-generator[zdp-mode="auto"] :is(
      #PanelUI-zen-gradient-generator-scheme-light,#PanelUI-zen-gradient-generator-scheme-dark),
    #PanelUI-zen-gradient-generator[zdp-mode="manual"] #PanelUI-zen-gradient-generator-scheme-auto {display:none!important}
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
  // Standalone picker. When the original picker is installed it owns the UI.
  const companion=()=>!!(w.gZenPickerMods || doc.getElementById("zen-picker-secondary-row"));
  const pad=panel.querySelector(".zen-theme-picker-gradient");
  const actions=id("color-actions");
  if(!pad || !actions) return;
  const favoritesKey="zen.dual-palette.favorites.v2";
  const inversionKey="zen.dual-palette.invert";
  const profiles=["Full","Pastel","Vibrant","Dark","Deep Dark","B&W"];
  const levels=[null,85,50,25,15,null];
  const explicit="explicit-lightness", gray="explicit-black-white";
  const make=(tag,name,parent)=>{
    const el=html(tag);
    el.id="zdp-"+name;
    parent.append(el);
    return el;
  };
  function button(name,title,path,parent){
    const el=make("button",name,parent);
    el.type="button";
    el.title=title;
    el.setAttribute("aria-label",title);
    const svg=doc.createElementNS("http://www.w3.org/2000/svg","svg");
    svg.setAttribute("viewBox","0 0 24 24");
    svg.setAttribute("aria-hidden","true");
    const shape=doc.createElementNS("http://www.w3.org/2000/svg","path");
    shape.setAttribute("d",path);
    svg.append(shape);
    el.append(svg);
    for(const type of ["mousedown","pointerdown","click","contextmenu"])
      el.addEventListener(type,e=>{e.stopPropagation();if(type==="contextmenu") e.preventDefault();});
    return el;
  }
  const wand=button("wand","Generate a gradient",
    "M3 18.5 14.5 7l2.6 2.6L5.6 21.1ZM12 9.5l2.6 2.6M6 4v4M4 6h4M18 2v3M16.5 3.5h3M20 13v4M18 15h4",pad);
  const palette=button("palette","Cycle palette",
    "M12 3a9 9 0 1 0 0 18c2 0 2.5-1.6 1.5-3.1-1.2-1.9.2-3.7 2-3.7h2.4c5.5 0 3.5-11.2-5.9-11.2ZM7 12h.5M9 8h.5M13 7h.5M16.5 10h.5",actions);
  const heart=button("heart","Save gradient",
    "M12 20.5 4 13C-2 6.5 6 0 12 6.9 18 0 26 6.5 20 13Z",actions);
  const message=make("span","notice",pad);
  message.setAttribute("role","status");
  let noticeTimer;
  function notify(label){
    message.textContent=label;
    w.clearTimeout(noticeTimer);
    noticeTimer=w.setTimeout(()=>{message.textContent="";},1250);
  }
  const shelf=make("div","favorites",view);
  const extras=make("div","tools",view);
  const track=make("div","wave",extras);
  const light=make("input","lightness",track);
  const knob=make("div","dial",extras);
  const dial=make("input","rotation",knob);
  for(const [el,title,max] of [[light,"Lightness",100],[dial,"Gradient angle",359]]){
    el.type="range"; el.min=0; el.max=max; el.step=1;
    el.title=title;
    el.setAttribute("aria-label",title);
  }
  let previewSpace=null;
  const extraKey=kind=>"zen.dual-palette."+kind+"."+
    (previewSpace||p.workspaceBeingEdited)?.uuid+"."+(mode==="manual"?shown:"shared");
  const activeTheme=()=>{
    const s=p.workspaceBeingEdited;
    return (mode==="manual" && pair(s)?.[shown]) || s?.theme;
  };
  const rotation=()=>pref.getIntPref(extraKey("angle"),135);
  function selectProfile(theme){
    const dot=theme?.gradientColors?.find(d=>!d.isCustom);
    if(dot?.type===gray) return 5;
    if(dot?.type!==explicit) return 0;
    const v=Number(dot.lightness??50);
    return v>=70?1:v>=38?2:v>=20?3:4;
  }
  function updateDial(){
    dial.value=rotation();
    knob.style.setProperty("--angle",dial.value+"deg");
    dial.title="Rotation "+dial.value+"°";
  }
  function updatePalette(){
    const t=activeTheme(), dot=t?.gradientColors?.find(d=>!d.isCustom);
    palette.disabled=!dot;
    palette.title="Palette: "+profiles[selectProfile(t)]+" · Click to cycle, right-click to reverse";
    light.disabled=!dot;
    light.value=Math.round(Number(dot?.lightness??50));
    light.title="Lightness "+light.value+"%";
  }
  function refreshTools(){
    const external=companion();
    for(const el of [extras,wand,heart,palette,shelf]) el.hidden=external;
    if(external || !p.workspaceBeingEdited) return;
    updateDial();
    if(open) importLegacy();
    updatePalette();
    showSaved();
  }
  const paint=p.getGradient;
  p.getGradient=(colors,...args)=>{
    if(companion() || !Array.isArray(colors)) return paint(colors,...args);
    const angle=rotation();
    if(colors.length>3){
      // Preserve Zen's hue and lightness state for the next drag.
      paint(colors.slice(0,1),...args);
      const opacity=Math.min(1,Math.max(0,Number(p.currentOpacity ?? 0.8)));
      const stops=swatches(colors).map(dot=>Array.isArray(dot.c)?
        "rgba("+dot.c.slice(0,3).join(",")+","+opacity+")":cssColor(dot.c));
      return "linear-gradient("+angle+"deg,"+stops.join(",")+")";
    }
    const raw=paint(colors,...args);
    if(typeof raw!=="string" || pref.getIntPref(extraKey("angle"),-1)<0) return raw;
    return raw.replace("var(--zen-gradient-base-angle)",angle+"deg")
      .replace(/linear-gradient\(-?[0-9.]+deg,/, "linear-gradient("+angle+"deg,");
  };
  function rotate(degrees){
    const angle=(Math.round(degrees)+360)%360;
    pref.setIntPref(extraKey("angle"),angle);
    updateDial();
    const s=p.workspaceBeingEdited;
    p.invalidateGradientCache(s.uuid);
    original.onWorkspaceChange(s,true,activeTheme());
    updateHeart();
  }
  dial.addEventListener("input",()=>rotate(Number(dial.value)));
  knob.addEventListener("wheel",e=>{
    e.preventDefault();rotate(rotation()+Math.sign(e.deltaY)*5);
  },{passive:false});
  knob.addEventListener("dblclick",()=>rotate(135));
  dial.addEventListener("pointerdown",e=>{
    if(e.button!==0) return;
    e.preventDefault();
    dial.setPointerCapture(e.pointerId);
    const rect=knob.getBoundingClientRect();
    const move=ev=>{
      const dx=ev.clientX-rect.left-rect.width/2, dy=ev.clientY-rect.top-rect.height/2;
      if(Math.hypot(dx,dy)>3) rotate(Math.atan2(dx,-dy)*180/Math.PI);
    };
    dial.addEventListener("pointermove",move);
    dial.addEventListener("lostpointercapture",()=>dial.removeEventListener("pointermove",move),{once:true});
    move(e);
  });
  function commitTheme(theme,angle){
    const s=p.workspaceBeingEdited;
    if(!s?.uuid || !theme?.gradientColors?.length) return;
    if(Number.isFinite(angle)) pref.setIntPref(extraKey("angle"),angle);
    if(mode==="manual"){
      if(!pair(s)) save(s,s.theme,true);
      save(s,theme,true);
    } else {
      s.theme=theme;
      spaces.saveWorkspace(s);
    }
    p.invalidateGradientCache(s.uuid);
    p.onWorkspaceChange(s,false,theme);
    refreshTools();
  }
  // Extend the native harmony table only on this picker instance.
  const harmonies=[...(p.colorHarmonies||[])];
  for(const n of [4,5,6]){
    harmonies.push({type:"zdp-ring-"+n,angles:Array.from({length:n-1},(_,i)=>(i+1)*360/n)});
    harmonies.push({type:"zdp-fan-"+n,angles:Array.from({length:n-1},(_,i)=>(i+1)*30)});
  }
  if(!companion() && Object.isExtensible(p)){
    Object.defineProperty(p,"colorHarmonies",{configurable:true,get:()=>harmonies});
  }
  function recolor(theme,index,value=levels[index]){
    const type=index===5?gray:index===0?"undefined":explicit;
    const brightness=Number(value??50);
    const size=pad.getBoundingClientRect().width/2 || 171;
    const gradientColors=theme.gradientColors.map(dot=>{
      if(dot.isCustom) return dot;
      const position=dot.position || p.calculateInitialPosition(dot.c);
      const dx=position.x-size,dy=position.y-size;
      const radius=Math.min(1,Math.hypot(dx,dy)/(size+15));
      const hue=(Math.atan2(dy,dx)*180/Math.PI+360)%360;
      const c=type===explicit?p.hsbToRgb(hue,1-radius,brightness/100):
        p.getColorFromPosition(position.x,position.y,type);
      return {...dot,position,type,c:c.map(v=>Math.max(0,Math.min(255,Math.round(v)))),
        lightness:type===explicit?brightness:Math.round(100*radius)};
    });
    return {...theme,gradientColors};
  }
  function cycle(step){
    const t=activeTheme();
    if(!t?.gradientColors?.length) return;
    const index=(selectProfile(t)+step+profiles.length)%profiles.length;
    commitTheme(recolor(t,index));
    notify(profiles[index]);
  }
  palette.addEventListener("click",()=>cycle(1));
  palette.addEventListener("contextmenu",()=>cycle(-1));
  wand.addEventListener("click",()=>{
    const pick=n=>Math.floor(Math.random()*n);
    const count=2+pick(5);
    const choices=harmonies.filter(h=>h.angles.length===count-1);
    const h=choices[pick(choices.length)];
    if(!h) return;
    const center=pad.getBoundingClientRect().width/2||171;
    const radius=center*(0.4+Math.random()*0.5), start=pick(360);
    const gradientColors=[0,...h.angles].map((offset,i)=>{
      const a=(start+offset)*Math.PI/180;
      return {algorithm:h.type,isPrimary:i===0,isCustom:false,
        position:{x:Math.round(center+Math.cos(a)*radius),y:Math.round(center+Math.sin(a)*radius)}};
    });
    const index=pick(5);
    const theme={...activeTheme(),type:"gradient",gradientColors,
      opacity:(60+pick(21))/100,texture:pick(7)/16};
    commitTheme(recolor(theme,index),pick(360));
    notify(profiles[index]+" · "+count+" colors");
  });
  light.addEventListener("input",()=>{
    const t=activeTheme();
    if(!t?.gradientColors?.length) return;
    const next=recolor(t,2,Number(light.value));
    // Keep the new lightness in Zen's native dot state during the drag.
    for(const dot of p.dots){
      const source=next.gradientColors.filter(d=>!d.isCustom)[dot.ID];
      if(!source) continue;
      dot.type=explicit;
      dot.lightness=source.lightness;
      dot.element.setAttribute("data-type",explicit);
      dot.element.style.setProperty("--zen-theme-picker-dot-color",cssColor(source.c));
    }
    paint(next.gradientColors);
    p.updateCurrentWorkspace();
  });
  light.addEventListener("change",()=>p.updateCurrentWorkspace(false));
  function cssColor(c){
    if(Array.isArray(c)) return "rgb("+c.slice(0,3).join(",")+")";
    return typeof c==="string" && /^(#[a-f0-9]{3,8}|rgba?\([\d.,% ]+\))$/i.test(c)?c:"transparent";
  }
  function readSaved(){
    try {
      const items=JSON.parse(pref.getStringPref(favoritesKey,"[]"));
      if(Array.isArray(items)) return items.filter(x=>x?.theme?.gradientColors?.length);
    } catch(e){console.warn("Invalid favorites",e);}
    return null;
  }
  const signature=({theme,angle})=>JSON.stringify([
    theme.gradientColors.map(d=>cssColor(d.c)),theme.opacity,theme.texture,
    theme.textureType,angle]);
  const snapshot=()=>({theme:activeTheme(),angle:rotation()});
  function updateHeart(items=readSaved()){
    if(companion()) return;
    const current=snapshot();
    heart.disabled=!items || !current.theme?.gradientColors?.length;
    const saved=!heart.disabled && items.some(item=>signature(item)===signature(current));
    heart.setAttribute("aria-pressed",String(saved));
    heart.title=saved?"Remove from favorites":"Save gradient";
    heart.setAttribute("aria-label",heart.title);
  }
  function showSaved(){
    const items=readSaved();
    updateHeart(items);
    shelf.replaceChildren();
    shelf.hidden=!items?.length;
    if(!items) return;
    items.forEach((item,index)=>{
      const chip=html("button");
      chip.type="button";
      chip.title="Apply favorite "+(index+1)+" · Right-click to remove";
      chip.setAttribute("aria-label",chip.title);
      const colors=item.theme.gradientColors.map(d=>cssColor(d.c));
      chip.style.background=colors.length===1?colors[0]:
        "linear-gradient("+item.angle+"deg,"+colors.join(",")+")";
      chip.addEventListener("click",()=>commitTheme(JSON.parse(JSON.stringify(item.theme)),item.angle));
      chip.addEventListener("contextmenu",e=>{
        e.preventDefault();
        const list=readSaved();
        if(!list) return;
        writeSaved(list.filter(entry=>signature(entry)!==signature(item)));
      });
      shelf.append(chip);
    });
  }
  function writeSaved(items){
    const json=JSON.stringify(items);
    if(json.length>850000){notify("Favorites full");return;}
    pref.setStringPref(favoritesKey,json);
    showSaved();
  }
  heart.addEventListener("click",()=>{
    const items=readSaved(), current=snapshot();
    if(!items || !current.theme?.gradientColors?.length) return;
    const i=items.findIndex(item=>signature(item)===signature(current));
    if(i<0) items.unshift(current);
    else items.splice(i,1);
    writeSaved(items);
    notify(i<0?"Gradient saved":"Favorite removed");
  });
  function importLegacy(){
    const key=extraKey("favorite"), json=pref.getStringPref(key,"");
    if(!json || pref.getBoolPref(key+".imported",false)) return;
    try {
      const item={theme:JSON.parse(json),angle:rotation()}, items=readSaved();
      if(!item.theme?.gradientColors?.length || !items) return;
      if(!items.some(v=>signature(v)===signature(item))) writeSaved([item,...items]);
      pref.setBoolPref(key+".imported",true);
    } catch(error){console.warn("Could not import saved gradient",error);}
  }
  // In-panel listboxes keep the translucent surface inside Zen's popup.
  const settingsBar=make("div","options",view);
  const menus=[];
  function dismiss(){
    for(const m of menus){
      m.list.hidden=true;
      m.trigger.setAttribute("aria-expanded","false");
    }
  }
  function refreshMenus(){
    for(const m of menus){
      const value=get(m.item);
      m.wrap.hidden=m.item.property===contrastKey && mode!=="auto";
      const label=m.item.options.find(o=>o.value===value)?.label;
      m.trigger.textContent=m.item.property===contrastKey?"Contrast · "+label:label;
      m.trigger.setAttribute("aria-label",m.item.label+", "+label);
      m.options.forEach((el,i)=>el.setAttribute("aria-selected",String(m.item.options[i].value===value)));
    }
  }
  schema.forEach((item,index)=>{
    const wrap=make("div","setting-"+index,settingsBar);
    const trigger=make("button","trigger-"+index,wrap);
    const list=make("div","list-"+index,wrap);
    trigger.type="button";
    trigger.setAttribute("aria-haspopup","listbox");
    trigger.setAttribute("aria-controls","zdp-list-"+index);
    trigger.setAttribute("aria-expanded","false");
    list.setAttribute("role","listbox");
    list.setAttribute("aria-label",item.label);
    list.hidden=true;
    const options=item.options.map((choice,i)=>{
      const el=make("button","option-"+index+"-"+i,list);
      el.type="button";
      el.textContent=choice.label;
      el.setAttribute("role","option");
      el.addEventListener("click",e=>{
        e.stopPropagation();
        dismiss();
        pref.setStringPref(item.property,choice.value);
        trigger.focus();
      });
      return el;
    });
    menus.push({item,wrap,trigger,list,options});
    function expand(){
      dismiss();
      list.hidden=false;
      trigger.setAttribute("aria-expanded","true");
      options[item.options.findIndex(o=>o.value===get(item))].focus({preventScroll:true});
    }
    trigger.addEventListener("click",e=>{
      e.stopPropagation();
      if(list.hidden) expand(); else dismiss();
    });
    wrap.addEventListener("keydown",e=>{
      if(e.key==="Tab"){dismiss();return;}
      if(list.hidden && !["ArrowDown","ArrowUp"].includes(e.key)) return;
      if(!["Escape","ArrowDown","ArrowUp","Home","End"].includes(e.key)) return;
      e.preventDefault();e.stopPropagation();
      if(e.key==="Escape"){dismiss();trigger.focus();return;}
      if(list.hidden){expand();return;}
      const i=options.indexOf(e.target);
      const next=e.key==="Home"?0:e.key==="End"?options.length-1:
        (i+(e.key==="ArrowDown"?1:-1)+options.length)%options.length;
      options[next].focus({preventScroll:true});
    });
  });
  panel.addEventListener("pointerdown",e=>{
    if(!settingsBar.contains(e.target)) dismiss();
  },true);
  const sourceKey="zen.dual-palette.windows-source";
  const lastKey="zen.dual-palette.windows-last-source";
  const windows=Services.appinfo?.OS==="WINNT";
  let previous=null, windowsDark=null, interval=null;
  const registryPath="Software\\Microsoft\\Windows\\CurrentVersion\\Themes\\Personalize";
  // Sine can provide ChromeUtils without exposing window.Components.
  let registry;
  if(windows){
    try {
      registry=ChromeUtils.importESModule("resource://gre/modules/WindowsRegistry.sys.mjs").WindowsRegistry;
    }catch{}
  }
  function readPair(){
    if(registry){
      try {
        const read=name=>{
          const v=registry.readRegKey(0x80000001,registryPath,name); // HKEY_CURRENT_USER
          return v===0 || v===1 ? v : null;
        };
        const apps=read("AppsUseLightTheme"), system=read("SystemUsesLightTheme");
        if(apps!==null || system!==null) return {apps,system};
      } catch{}
    }
    let key;
    try {
      const xp=w.Components ?? Components;
      const reg=xp.interfaces.nsIWindowsRegKey;
      key=xp.classes["@mozilla.org/windows-registry-key;1"].createInstance(reg);
      key.open(reg.ROOT_KEY_CURRENT_USER,registryPath,reg.ACCESS_QUERY_VALUE);
      const read=name=>{
        try {
          const n=key.readIntValue(name);
          return n===0 || n===1 ? n : null;
        } catch {return null;}
      };
      return {apps:read("AppsUseLightTheme"),system:read("SystemUsesLightTheme")};
    } catch {return {apps:null,system:null};}
    finally {try {key?.close();} catch{}}
  }
  const follows=()=>mode!=="default" || pref.getBoolPref(inversionKey,false);

  // Some switchers update only one of Windows' two appearance values.
  function readAppearance(){
    if(!windows || !follows()) return;
    const {apps,system}=readPair();
    if(apps===null && system===null){windowsDark=null;return;}
    let source=pref.getStringPref(sourceKey,"detect");
    if(source==="detect"){
      const last=pref.getStringPref(lastKey,"apps");
      source=last;
      if(previous){
        if(apps!==null && previous.apps!==null && apps!==previous.apps) source="apps";
        else if(system!==null && previous.system!==null && system!==previous.system) source="system";
      }
      if(source!==last) pref.setStringPref(lastKey,source);
    }
    previous={apps,system};
    windowsDark=(source==="system" ? system??apps : apps??system)===0;
  }
  // Only a picker button starts a preview. A scheme written by system sync
  // must never be mistaken for a user's pinned preview on the next OS change.
  let preview=null, previewFromOther=null;
  function currentPreview(){
    if(mode!=="manual") return null;
    if(preview!==null) return preview;
    if(!windows) return null;
    for(const win of Services.wm.getEnumerator("navigator:browser")){
      if(win!==w && !win.closed && win.__zdpPreview!=null) return win.__zdpPreview;
    }
    return null;
  }
  function choosePreview(value){
    preview=value;
    previewFromOther=null;
    w.__zdpPreview=value;
  }
  // Use the same appearance for the gradient underlay, foreground and stored pair.
  // A manual preview temporarily takes precedence over the Windows reading.
  const ownDark=Object.getOwnPropertyDescriptor(p,"isDarkMode");
  const getter=ownDark?.get || Object.getOwnPropertyDescriptor(Object.getPrototypeOf(p),"isDarkMode")?.get;
  const darkNow=()=>{
    if(follows()){
      if(mode==="manual" && preview!==null) return preview===0;
      if(mode==="manual" && previewFromOther!==null) return previewFromOther===0;
      const selected=pref.getIntPref(scheme,2);
      if(mode==="default" && selected!==2) return selected===0;
      if(windowsDark!==null) return windowsDark;
    }
    return getter ? getter.call(p) : p.isDarkMode;
  };
  if(windows && getter && (ownDark?.configurable || (!ownDark && Object.isExtensible(p)))){
    Object.defineProperty(p,"isDarkMode",{configurable:true,get:darkNow});
  }
  // The gradient picker is local to a window. Gecko's chrome and content
  // preferences are profile-wide, including existing tabs and about: pages.
  const syncKey="zen.dual-palette.sync-appearance";
  const backupKey="zen.dual-palette.previous-appearance";
  const chromeKey="browser.theme.toolbar-theme";
  const themeKey="browser.theme.content-theme";
  const webKey="layout.css.prefers-color-scheme.content-override";
  const appearanceKeys=[scheme,chromeKey,themeKey,webKey];
  let writing=false;
  function syncAppearance(release=false){
    if(!windows || writing) return;
    previewFromOther=currentPreview();
    const active=!release && follows() && windowsDark!==null && pref.getBoolPref(syncKey,true);
    const old=pref.getStringPref(backupKey,"");
    if(!active && !old) return;
    writing=true;
    try {
      const state=old?JSON.parse(old):{};
      const target=darkNow()?0:1;
      for(const key of appearanceKeys){
        if(pref.prefIsLocked(key)) continue;
        const current=pref.getIntPref(key,2);
        const entry=state[key];
        if(!active || (key===scheme && mode==="default")){
          // Keep edits from other components made after our last write.
          if(entry && current===entry.applied){
            if(entry.before===null) pref.clearUserPref(key);
            else if(Number.isInteger(entry.before)) pref.setIntPref(key,entry.before);
          }
          continue;
        }
        // Zen's Automatic scheme can resolve to a different theme on popup
        // close. Apply the same explicit target to Zen, Settings and websites.
        const value=target;
        if(current===value) continue;
        const before=entry && current===entry.applied ? entry.before :
          (pref.prefHasUserValue(key)?current:null);
        state[key]={before,applied:value};
        pref.setStringPref(backupKey,JSON.stringify(state));
        pref.setIntPref(key,value);
      }
      if(!active) pref.clearUserPref(backupKey);
    }catch(error){
      console.warn("Zen Dual Palette appearance sync",error);
    }finally{writing=false;}
  }
  function releaseAppearance(){
    if(!windows) return;
    w.__zdpAppearanceActive=false;
    for(const other of Services.wm.getEnumerator("navigator:browser")){
      if(other!==w && !other.closed && other.__zdpAppearanceActive) return;
    }
    syncAppearance(true);
  }
  function monitor(){
    readAppearance();
    if(windows && follows()){
      if(interval===null) interval=w.setInterval(checkWindows,2000);
    }else if(interval!==null){
      w.clearInterval(interval);
      interval=null;
      previous=null;
      windowsDark=null;
    }
  }
  function checkWindows(){
    if(w.closed || !windows || !follows()) return;
    readAppearance();
    syncAppearance();
    if(shown!==side()) draw();
  }
  readAppearance();
  const side=()=>darkNow()?"dark":"light";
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
    syncAppearance();
    refreshMenus();
    refreshTools();
    panel.setAttribute("zdp-mode",mode);
    if(mode==="auto") root.setAttribute("zdp-ink",side());
    else root.removeAttribute("zdp-ink");
    for(const name of ["auto","light","dark"]){
      const selected=mode==="auto"?"auto":mode==="manual"?shown:pref.getIntPref(scheme,2)===2?"auto":side();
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
  function followSystem(){
    if(windows && windowsDark!==null && pref.getBoolPref(syncKey,true)){
      syncAppearance();
    }else setScheme(2);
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
    if(writing) return;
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
    if(mode==="auto") followSystem();
    else if(open){
      if(button===id("scheme-light")) choosePreview(1);
      if(button===id("scheme-dark")) choosePreview(0);
      if(preview!==null) setScheme(preview);
    }
    draw(true);
  },true);
  panel.addEventListener("popupshowing",event=>{
    if(event.target!==panel) return;
    readAppearance();
    open=true;
    if(mode!=="default") followSystem();
    draw();
    sync();
  },true);
  // Run after Zen's own popuphidden handler serializes the outgoing dots.
  panel.addEventListener("popuphidden",event=>{
    if(event.target!==panel) return;
    open=false;
    choosePreview(null);
    readAppearance();
    dismiss();
    flush();
    if(mode!=="default"){
      followSystem();
      draw(true);
      // Recheck after native close handlers and theme observers finish.
      if(windows) w.setTimeout(checkWindows,100);
    }
  });
  function settings(){
    flush();
    dismiss();
    const previous=mode;
    mode=get(schema[0]);
    level=get(schema[1]);
    monitor();
    if(previous!==mode) choosePreview(null);
    if(mode!=="default") followSystem();
    else if(previous==="manual") setScheme(2);
    draw(true);
  }
  const renderWithMode=p.onWorkspaceChange;
  p.onWorkspaceChange=function(...args){
    const result=renderWithMode.apply(this,args);
    if(open && !companion()){updatePalette();updateHeart();}
    return result;
  };
  const media=w.matchMedia("(prefers-color-scheme: dark)");
  function changed(){
    if(writing) return;
    w.setTimeout(()=>{
      if(w.closed) return;
      readAppearance();
      if(mode==="auto") followSystem();
      if(follows()) draw();
      sync();
    },0);
  }
  for(const key of [modeKey,contrastKey,inversionKey,sourceKey,syncKey]) pref.addObserver(key,settings);
  pref.addObserver(scheme,changed);
  media.addEventListener("change",changed);
  if(windows){
    w.__zdpAppearanceActive=true;
    Services.obs.addObserver(changed,"look-and-feel-changed");
    w.addEventListener("focus",checkWindows);
  }
  monitor();
  w.addEventListener("unload",()=>{
    if(interval!==null) w.clearInterval(interval);
    if(windows){
      Services.obs.removeObserver(changed,"look-and-feel-changed");
      w.removeEventListener("focus",checkWindows);
      if(Object.getOwnPropertyDescriptor(p,"isDarkMode")?.get===darkNow){
        if(ownDark) Object.defineProperty(p,"isDarkMode",ownDark);
        else delete p.isDarkMode;
      }
    }
    pref.removeObserver(scheme,changed);
    for(const key of [modeKey,contrastKey,inversionKey,sourceKey,syncKey]) pref.removeObserver(key,settings);
    media.removeEventListener("change",changed);
    flush();
    choosePreview(null);
    if(open && mode==="manual") setScheme(2);
    releaseAppearance();
  },{once:true});
  if(mode!=="default") followSystem();
  sync();
  if(mode!=="default" || pref.getBoolPref(inversionKey,false)) draw(true);
})().catch(error=>console.error("Zen Dual Palette",error));
