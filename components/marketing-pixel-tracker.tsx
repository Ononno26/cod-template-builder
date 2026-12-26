"use client";
import {useEffect} from "react";
export type PixelIntegration={platform:string;pixel_id:string|null;conversion_label:string|null;browser_enabled:boolean;server_enabled:boolean};
declare global{interface Window{fbq?:any;ttq?:any;gtag?:any;dataLayer?:any[]}}
export function trackPixelEvent(event:"InitiateCheckout"|"Purchase",value?:number,eventId?:string,transactionId?:string){
 if(typeof window==="undefined")return;
 const amount=Number(value||0);
 if(window.fbq){if(event==="Purchase")window.fbq("track","Purchase",{value:amount,currency:"BDT"},{eventID:eventId});else window.fbq("track","InitiateCheckout",{}, {eventID:eventId})}
 if(window.ttq){if(event==="Purchase")window.ttq.track("CompletePayment",{value:amount,currency:"BDT"},{event_id:eventId});else window.ttq.track("InitiateCheckout",{}, {event_id:eventId})}
 if(window.gtag){if(event==="Purchase")window.gtag("event","purchase",{value:amount,currency:"BDT",transaction_id:transactionId||eventId,event_id:eventId});else window.gtag("event","begin_checkout",{event_id:eventId})}
 const config=(window as any).__codPixelConfig as PixelIntegration[]|undefined;
 const ads=config?.find(x=>x.platform==="google_ads"&&x.browser_enabled&&x.pixel_id&&x.conversion_label);
 if(event==="Purchase"&&ads&&window.gtag)window.gtag("event","conversion",{send_to:ads.pixel_id+"/"+ads.conversion_label,value:amount,currency:"BDT",transaction_id:transactionId||eventId});
}
export default function MarketingPixelTracker({integrations}:{integrations:PixelIntegration[]}){
 useEffect(()=>{
  const active=integrations.filter(x=>x.browser_enabled&&x.pixel_id);
  (window as any).__codPixelConfig=active;
  const addScript=(id:string,src:string)=>{if(document.getElementById(id))return;const script=document.createElement("script");script.id=id;script.async=true;script.src=src;document.head.appendChild(script)};
  const meta=active.find(x=>x.platform==="meta");
  if(meta?.pixel_id){if(!window.fbq){const f:any=function(...args:any[]){f.callMethod?f.callMethod.apply(f,args):f.queue.push(args)};f.queue=[];f.loaded=true;f.version="2.0";window.fbq=f;addScript("cod-meta-pixel","https://connect.facebook.net/en_US/fbevents.js")}window.fbq("init",meta.pixel_id);window.fbq("track","PageView")}
  const tiktok=active.find(x=>x.platform==="tiktok");
  if(tiktok?.pixel_id){if(!window.ttq){const q:any=[];q.methods=["page","track","identify","instances","debug","on","off","once","ready","alias","group","enableCookie","disableCookie","holdConsent","revokeConsent","grantConsent"];q.setAndDefer=function(t:any,e:string){t[e]=function(){t.push([e].concat(Array.prototype.slice.call(arguments,0)))}};q.instance=function(t:string){const e=q._i[t]||[];for(let i=0;i<q.methods.length;i++)q.setAndDefer(e,q.methods[i]);return e};q.load=function(t:string){const e="https://analytics.tiktok.com/i18n/pixel/events.js";q._i=q._i||{};q._i[t]=[];q._i[t]._u=e;q._t=q._t||{};q._t[t]=+new Date;q._o=q._o||{};q._o[t]={};addScript("cod-tiktok-pixel",e+"?sdkid="+t+"&lib=ttq")};q.page=function(){q.instance(tiktok.pixel_id!).page()};q.track=function(...args:any[]){q.instance(tiktok.pixel_id!).track(...args)};window.ttq=q;q.load(tiktok.pixel_id)}window.ttq.page()}
  const ga=active.find(x=>x.platform==="ga4");
  const ads=active.find(x=>x.platform==="google_ads"&&x.pixel_id);
  const ids=[ga?.pixel_id,ads?.pixel_id].filter(Boolean) as string[];
  if(ids.length){if(!window.gtag){window.dataLayer=window.dataLayer||[];window.gtag=function(){window.dataLayer!.push(arguments)};window.gtag("js",new Date())}addScript("cod-google-tag","https://www.googletagmanager.com/gtag/js?id="+encodeURIComponent(ids[0]));for(const id of ids)window.gtag("config",id)}
  return()=>{};
 },[integrations]);
 return null;
}

export function getPixelBrowserContext(){
 if(typeof window==="undefined")return {};
 const cookies=document.cookie.split(";").map(x=>x.trim());
 const get=(name:string)=>cookies.find(x=>x.startsWith(name+"="))?.slice(name.length+1)||"";
 const ga=get("_ga");
 const match=ga.match(/^GA\\d+\\.\\d+\\.(.+)$/);
 return {client_id:match?.[1]||"",fbp:get("_fbp"),fbc:get("_fbc"),page_url:window.location.href};
}
