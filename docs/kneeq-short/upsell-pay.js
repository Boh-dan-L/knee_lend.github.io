'use strict';
(async () => {
  const api='https://bayer-mqvycgikcq-ew.a.run.app/knee-short-upgrade';
  const checkout=document.querySelector('#upgrade-form');
  const paid=document.querySelector('#ks-paid');
  const status=document.querySelector('#ks-verify');
  const error=document.querySelector('#ks-message');
  let key=window.kneeShortCheckoutKey||'';
  try { key=key||sessionStorage.getItem('knee_short_checkout_key')||''; }catch(_){}
  const params=new URLSearchParams(location.search);
  const post=async endpoint=>{
    const r=await fetch(api+endpoint,{method:'POST',cache:'no-store',headers:{'Content-Type':'application/json'},body:JSON.stringify({key}),signal:AbortSignal.timeout(9500)});
    const data=await r.json();
    if(!r.ok){const e=new Error(data.error);e.code=data.error;throw e;}
    return data;
  };
  let confirmed=false, busy=false;
  checkout.addEventListener('submit',async e=>{
    e.preventDefault();
    if(!confirmed||busy)return;
    busy=true;
    const button=e.submitter, label=button?.textContent;
    if(button){button.disabled=true;button.textContent='Формуємо платіж…';}
    error.textContent='';
    try{
      const d=await post('/checkout');
      if(d.done && d.done.startsWith(api+'/thank-you-500/?r=')){location.assign(d.done);return;}
      if(d.action!=='https://secure.wayforpay.com/pay'||Number(d.payment?.amount)!==500||d.payment?.currency!=='UAH')throw Error('Invalid checkout');
      const f=document.createElement('form'); f.method='POST';f.action='https://secure.wayforpay.com/pay';f.hidden=true;
      for(const [k,v] of Object.entries(d.payment)){
        for(const x of Array.isArray(v)?v:[v]){
          if(!['string','number'].includes(typeof x))throw Error('Invalid payment field');
          const i=document.createElement('input');i.type='hidden';i.name=Array.isArray(v)?k+'[]':k;i.value=x;f.append(i);
        }
      }
      document.body.append(f);HTMLFormElement.prototype.submit.call(f);
    }catch(e){
      if(document.querySelector('#upgrade-offer').open) document.querySelector('#upgrade-offer').close();
      error.textContent=e.code==='gateway_processing'?'Попередня доплата ще обробляється. Не сплачуйте повторно.':'Не вдалося сформувати доплату. Доступ до курсу не змінився. Спробуйте ще раз.';
      if(button){button.disabled=false;button.textContent=label;}
      busy=false;
    }
  });
  try{
    if(!/^ORD-[a-f0-9]{12}\.[0-9]{1,12}\.[a-f0-9]{64}$/.test(key))throw Error('Missing payment session');
    const d=await post('/access');
    if(d.order_ref!==params.get('order_ref')||d.event_id!==params.get('event_id')||params.get('value')!=='490'||params.get('currency')!=='UAH')throw Error('Receipt mismatch');
    confirmed=true; paid.hidden=false;status.hidden=true;
    const tags=document.createElement('script');tags.src='/kneeq-short/receipt-490-existing-tags.js';
    document.head.append(tags);
  } catch(_) {
    status.textContent='Не вдалося відкрити підтвердження. Оновіть сторінку або зверніться в підтримку.';
    const a=document.createElement('a');a.href='https://t.me/bogdanrehab';a.textContent=' Написати в Telegram';status.append(a);
  }
})();
