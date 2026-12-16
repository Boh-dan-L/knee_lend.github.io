(() => {
  "use strict";
  const $ = id => document.getElementById(id);
  const visible = (id, show) => { if ($(id)) $(id).hidden = !show; };
  let opener;
  function open(id, source) {
    const dialog = $(id);
    if (!dialog || dialog.open) return;
    opener = source;
    dialog.showModal();
    dialog.querySelector("[data-close-dialog]")?.focus();
  }
  document.querySelectorAll("[data-open-dialog]").forEach(btn => btn.addEventListener("click",()=>open(btn.dataset.openDialog,btn)));
  document.querySelectorAll("[data-close-dialog]").forEach(btn => btn.addEventListener("click",()=>btn.closest("dialog")?.close()));
  document.querySelectorAll("dialog").forEach(dialog => {
    dialog.addEventListener("close",()=>opener?.focus({preventScroll:true}));
    dialog.addEventListener("click",event=>{
      if(event.target!==dialog)return;
      const r=dialog.getBoundingClientRect();
      if(event.clientX<r.left||event.clientX>r.right||event.clientY<r.top||event.clientY>r.bottom)dialog.close();
    });
  });


  function getOrigin(){
    try{
      const value=window.KNEE_V2_CHECKOUT_ORIGIN;
      if(typeof value!=="string")return null;
      const url=new URL(value);
      return url.protocol==="https:"&&url.hostname.endsWith(".run.app")&&
        url.origin===value&&!url.username&&!url.password&&!url.port?url.origin:null;
    }catch{return null;}
  }
  const activeButtons=new Map();
  function reset() {
    for(const [button,children] of activeButtons) {
      button.replaceChildren(...children);
      button.disabled=false;
      button.removeAttribute("aria-busy");
    }
    activeButtons.clear();
  }
  window.addEventListener("pageshow",reset);
  const paymentOrigin=getOrigin();
  if(paymentOrigin){
    fetch(paymentOrigin+"/v2-knee/api/v2/warm",{mode:"no-cors",credentials:"omit",cache:"no-store",referrerPolicy:"no-referrer"}).catch(()=>{});
  }
  function attributionFragment(){
    const params=new URLSearchParams(location.search);
    const take=k=>{const values=params.getAll(k);return values.length===1?values[0]:"";};
    const src=take("utm_source").toLowerCase(), medium=take("utm_medium").toLowerCase();
    const campaign=take("utm_campaign"), ad=take("utm_content"), aset=take("utm_adset");
    if(["gclid","dclid","ttclid","msclkid","gbraid","wbraid"].some(k=>params.has(k)))return "";
    if(!["meta","facebook","fb","instagram","ig"].includes(src)||
       !["paid","cpc","paid_social","paidsocial"].includes(medium)||
       !/^[1-9][0-9]{11,23}$/.test(campaign)||! /^[1-9][0-9]{11,23}$/.test(ad))return "";
    const out={utm_source:src,utm_medium:medium,utm_campaign:campaign,utm_content:ad};
    if(/^[1-9][0-9]{11,23}$/.test(aset))out.utm_adset=aset;
    return "#"+new URLSearchParams(out).toString();
  }
  function planSelected(plan,button){
    const origin=getOrigin();
    if(!origin) {
      const text="Оплата поки недоступна. Оновіть сторінку та спробуйте ще раз.";
      const dialog=document.querySelector("dialog[open]");
      if(dialog){
        let alert=dialog.querySelector("[data-stage-alert]");
        if(!alert){alert=document.createElement("p");alert.dataset.stageAlert="";alert.className="demo-error";alert.setAttribute("role","alert");dialog.querySelector("section,div")?.append(alert);}
        alert.textContent=text;
      }else{
        const alert=$("checkout-stage-error");
        alert.textContent=text;alert.hidden=false;
      }
      return;
    }
    if(activeButtons.size)return;
    activeButtons.set(button,[...button.childNodes]);
    button.disabled=true;
    button.setAttribute("aria-busy","true");
    const spinner=document.createElement("span");
    spinner.className="v2-pay-spinner";
    spinner.setAttribute("aria-hidden","true");
    button.replaceChildren(spinner,document.createTextNode("Формуємо платіж…"));
    // Only the chosen package leaves this origin; no analytics, query tags or session data.
    const handoff=document.createElement("a");
    handoff.href=origin+"/v2-knee/checkout/?plan="+plan+"&start=1"+attributionFragment();
    handoff.referrerPolicy="origin";
    handoff.hidden=true;
    document.body.appendChild(handoff);
    handoff.click();
    handoff.remove();
  }
  document.querySelectorAll(".pay-btn").forEach(button=>button.addEventListener("click",()=>{
    const plan={knee_590:"base",knee_1090:"bundle"}[button.dataset.productId];
    if(plan)planSelected(plan,button);
  }));
    document.querySelectorAll(".bs-faq__q").forEach(btn=>{
      const panel=$(btn.getAttribute("aria-controls"));
      if(!panel)return;
      panel.hidden=true;
      btn.addEventListener("click",()=>{
        const expanded=btn.getAttribute("aria-expanded")==="true";
        btn.setAttribute("aria-expanded",String(!expanded));
        panel.hidden=expanded;
        panel.classList.toggle("is-open",!expanded);
        panel.style.maxHeight=expanded?"":panel.scrollHeight+"px";
      });
    });
    const hero=document.querySelector("#hero .pay-btn"),sticky=document.querySelector(".lp-sticky-cta");
    if(hero&&sticky){
      const toggle=()=>{sticky.hidden=hero.getBoundingClientRect().bottom>0||!!document.querySelector("dialog[open]");};
      window.addEventListener("scroll",toggle,{passive:true});
      document.querySelectorAll("dialog").forEach(dialog=>new MutationObserver(toggle).observe(dialog,{attributes:true,attributeFilter:["open"]}));
      toggle();
    }
})();
