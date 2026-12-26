import {NextRequest,NextResponse} from "next/server";
import {createClient} from "@supabase/supabase-js";
import {createHash} from "node:crypto";
import {decryptPixelSecret} from "@/lib/pixel-credentials";
export const runtime="nodejs";
type Integration={platform:string;pixel_id:string|null;conversion_label:string|null;browser_enabled:boolean;server_enabled:boolean};
const hash=(value:string)=>createHash("sha256").update(value).digest("hex");
const normalizePhone=(value:string)=>value.replace(/\D/g,"").replace(/^0/,"88");
export async function POST(request:NextRequest){
 try{
  const body=await request.json();
  const orderId=String(body.order_id||"");
  const eventId=String(body.event_id||"");
  const orderSource=body.order_source==="store_orders"?"store_orders":"cod_orders";
  if(!/^[0-9a-f-]{36}$/i.test(orderId)||!/^[a-zA-Z0-9_-]{8,100}$/.test(eventId))return NextResponse.json({error:"Invalid event reference"},{status:400});
  const url=process.env.NEXT_PUBLIC_SUPABASE_URL,serviceKey=process.env.SUPABASE_SERVICE_ROLE_KEY;
  if(!url||!serviceKey)return NextResponse.json({error:"Server-side tracking is not configured"},{status:503});
  const db=createClient(url,serviceKey,{auth:{persistSession:false,autoRefreshToken:false}});
  const orderQuery=orderSource==="store_orders"
   ?db.from("store_orders").select("id,customer_name,customer_phone,total_amount,created_at").eq("id",orderId).maybeSingle()
   :db.from("cod_orders").select("id,customer_name,customer_phone,total_amount,landing_page_id,created_at").eq("id",orderId).maybeSingle();
  const [{data:order,error:orderError},{data:integrations,error:integrationError}]=await Promise.all([
   orderQuery,db.from("pixel_integrations").select("platform,pixel_id,conversion_label,browser_enabled,server_enabled").eq("server_enabled",true)
  ]);
  if(orderError||!order)return NextResponse.json({error:"Order not found"},{status:404});
  if(integrationError)return NextResponse.json({error:"Pixel configuration unavailable"},{status:500});
  const {error:dedupeError}=await db.from("pixel_server_events").insert({event_id:eventId,order_id:order.id,order_source:orderSource,event_name:"Purchase"});
  if(dedupeError?.code==="23505"){
   const {data:previous}=await db.from("pixel_server_events").select("results").eq("event_id",eventId).maybeSingle();
   const previousResults=Array.isArray(previous?.results)?previous.results as {status:string}[]:[];
   if(previousResults.length&&previousResults.every(result=>result.status==="sent"))return NextResponse.json({ok:true,duplicate:true});
   await db.from("pixel_server_events").update({results:null,processed_at:null}).eq("event_id",eventId);
  }else if(dedupeError)return NextResponse.json({error:"Could not register conversion event"},{status:500});
  const active=(integrations||[]) as Integration[];
  const value=Number(order.total_amount||0),currency="BDT",now=Math.floor(Date.now()/1000);
  const forwarded=request.headers.get("x-forwarded-for")?.split(",")[0]?.trim();
  const ip=forwarded||request.headers.get("x-real-ip")||"";
  const ua=request.headers.get("user-agent")||"",cookie=request.headers.get("cookie")||"";
  const getCookie=(name:string)=>cookie.split(";").map(x=>x.trim()).find(x=>x.startsWith(name+"="))?.slice(name.length+1)||"";
  const fbp=getCookie("_fbp"),fbc=getCookie("_fbc");
  const clientId=String(body.client_id||"").slice(0,120);
  const pageUrl=String(body.page_url||"").slice(0,1000);
  const outcomes:{platform:string;status:string}[]=[];
  let metaToken="";
  if(active.some(x=>x.platform==="meta")){
   const {data:secret}=await db.from("pixel_provider_secrets").select("secret_ciphertext").eq("platform","meta").maybeSingle();
   if(secret?.secret_ciphertext){try{metaToken=decryptPixelSecret(secret.secret_ciphertext)}catch{metaToken=""}}
  }
  await Promise.all(active.map(async item=>{
   if(!item.pixel_id)return;
   try{
    if(item.platform==="meta"){
     if(!metaToken){outcomes.push({platform:"meta",status:"missing_or_invalid_server_token"});return}
     const user_data:any={ph:[hash(normalizePhone(order.customer_phone))],client_user_agent:ua};
     if(ip)user_data.client_ip_address=ip;if(fbp)user_data.fbp=fbp;if(fbc)user_data.fbc=fbc;
     const response=await fetch("https://graph.facebook.com/"+(process.env.META_GRAPH_API_VERSION||"v25.0")+"/"+encodeURIComponent(item.pixel_id)+"/events?access_token="+encodeURIComponent(metaToken),{method:"POST",headers:{"content-type":"application/json"},body:JSON.stringify({data:[{event_name:"Purchase",event_time:now,event_id:eventId,event_source_url:pageUrl,action_source:"website",user_data,custom_data:{currency,value,order_id:order.id}}]})});
     outcomes.push({platform:"meta",status:response.ok?"sent":"provider_error"});return;
    }
    if(item.platform==="tiktok"){
     const token=process.env.TIKTOK_EVENTS_API_ACCESS_TOKEN;
     if(!token){outcomes.push({platform:"tiktok",status:"missing_server_token"});return}
     const user:any={external_id:hash(normalizePhone(order.customer_phone)),user_agent:ua};if(ip)user.ip=ip;
     const response=await fetch("https://business-api.tiktok.com/open_api/v1.3/event/track/",{method:"POST",headers:{"content-type":"application/json","Access-Token":token},body:JSON.stringify({event_source:"web",event_source_id:item.pixel_id,data:[{event:"CompletePayment",event_time:now,event_id:eventId,user,properties:{currency,value,order_id:order.id},page:{url:pageUrl}}]})});
     outcomes.push({platform:"tiktok",status:response.ok?"sent":"provider_error"});return;
    }
    if(item.platform==="ga4"){
     const secret=process.env.GA4_API_SECRET;
     if(!secret||!clientId){outcomes.push({platform:"ga4",status:!secret?"missing_server_secret":"missing_client_id"});return}
     const response=await fetch("https://www.google-analytics.com/mp/collect?measurement_id="+encodeURIComponent(item.pixel_id)+"&api_secret="+encodeURIComponent(secret),{method:"POST",headers:{"content-type":"application/json"},body:JSON.stringify({client_id:clientId,events:[{name:"purchase",params:{transaction_id:order.id,value,currency,engagement_time_msec:1,event_id:eventId}}]})});
     outcomes.push({platform:"ga4",status:response.ok?"sent":"provider_error"});return;
    }
    if(item.platform==="google_ads")outcomes.push({platform:"google_ads",status:"server_api_requires_gclid_oauth_setup"});
   }catch{outcomes.push({platform:item.platform,status:"request_failed"})}
  }));
  await db.from("pixel_server_events").update({results:outcomes,processed_at:new Date().toISOString()}).eq("event_id",eventId);
  return NextResponse.json({ok:true,results:outcomes});
 }catch{return NextResponse.json({error:"Unable to process server-side event"},{status:500})}
}
