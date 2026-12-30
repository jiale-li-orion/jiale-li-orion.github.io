import{t as e}from"./clips.Je3V3_c2.js";var t=`<!doctype html><html><head><meta charset="utf-8">
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; media-src data: blob:; img-src data: blob:; font-src data:; form-action 'none'; base-uri 'none'">`;function n(e,n){return t+`<script>
    addEventListener("keydown",e=>{
      if(e.key==="Escape") parent.postMessage({event:"close-replay"},"*");
    });
    addEventListener("DOMContentLoaded",()=>{
      const media=document.querySelector("audio,video");
      if(!media)return;
      const sync=()=>parent.postMessage({event:"playhead",time:media.currentTime},"*");
      function ready(){
        if(${n}>0) media.currentTime=${n};
        media.addEventListener("timeupdate",sync);
        media.addEventListener("seeked",sync);
      }
      if(media.readyState)ready();else media.addEventListener("loadedmetadata",ready,{once:true});
    });
  <\/script>`+e.replace(/^\s*<!doctype html>/i,``)}function r(e,t){let r=e.querySelector(`.replay-link`),i=e.querySelector(`dialog`),a=i?.querySelector(`iframe`),o=i?.querySelector(`[role="status"]`),s=e.querySelector(`video`);if(!r||!i||!a||!o||!s||!i.showModal)return;let c=o.textContent,l=new URL(r.href);if(l.origin!==location.origin||!l.pathname.endsWith(`.txt`))return;r.setAttribute(`aria-haspopup`,`dialog`);let u,d=0,f=()=>{u?.abort(),u=void 0,a.hidden=!0,a.removeAttribute(`srcdoc`),i.open&&i.close()};t.addEventListener(`abort`,f,{once:!0}),i.addEventListener(`close`,()=>{if(f(),!t.aborted&&d!==s.currentTime){s.currentTime=d,s.controls=!0;let e=s.parentElement?.querySelector(`button`);e&&(e.hidden=!0)}},{signal:t}),i.addEventListener(`click`,e=>{e.target===i&&i.close()},{signal:t}),r.addEventListener(`click`,async e=>{if(e.defaultPrevented||e.ctrlKey||e.metaKey||e.altKey||e.shiftKey||(e.preventDefault(),u))return;s.pause(),d=s.currentTime,u=new AbortController;let t=u.signal;o.hidden=!1,o.textContent=c,i.showModal(),window.addEventListener(`message`,e=>{if(e.source!==a.contentWindow||e.origin!==`null`||!i.open)return;let t=e.data;t?.event===`close-replay`&&i.close(),t?.event===`playhead`&&Number.isFinite(t.time)&&t.time>=0&&t.time<=Number(s.dataset.duration)&&(d=t.time)},{signal:t});try{let e=await fetch(l,{signal:AbortSignal.any([t,AbortSignal.timeout(2e4)]),mode:`same-origin`,redirect:`error`,credentials:`omit`});if(!e.ok||Number(e.headers.get(`content-length`))>16777216)throw Error(`Unavailable replay`);let r=await e.text();if(t.aborted)return;if(r.length>16777216||!/^\s*<!doctype html>/i.test(r))throw Error(`Invalid replay`);a.srcdoc=n(r,d),o.hidden=!0,a.hidden=!1}catch{t.aborted||(o.textContent=o.dataset.error??``)}},{signal:t})}function i(t,n){e(t,n);for(let e of t.querySelectorAll(`.article-clip`))r(e,n)}export{i as mountArticleClips};