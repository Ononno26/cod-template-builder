"use client";
import {useEffect,useState} from "react";
import {usePathname} from "next/navigation";
import MarketingPixelTracker,{type PixelIntegration} from "@/components/marketing-pixel-tracker";
import {getSupabaseClient} from "@/lib/supabase";
export default function GlobalMarketingPixelTracker(){
 const pathname=usePathname();
 const [integrations,setIntegrations]=useState<PixelIntegration[]>([]);
 useEffect(()=>{
  if(pathname.startsWith("/admin")||pathname.startsWith("/dashboard")||pathname.startsWith("/login")){setIntegrations([]);return}
  let active=true;
  void getSupabaseClient().from("pixel_integrations").select("platform,pixel_id,conversion_label,browser_enabled,server_enabled").eq("browser_enabled",true).not("pixel_id","is",null).then(({data})=>{if(active)setIntegrations((data||[]) as PixelIntegration[])});
  return()=>{active=false};
 },[pathname]);
 return <MarketingPixelTracker key={pathname} integrations={integrations}/>;
}
