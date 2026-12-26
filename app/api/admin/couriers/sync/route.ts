import {NextRequest,NextResponse} from "next/server";
import {createClient} from "@supabase/supabase-js";
import {decryptPixelSecret} from "@/lib/pixel-credentials";
export const runtime="nodejs";
export async function POST(request:NextRequest){
 const url=process.env.NEXT_PUBLIC_SUPABASE_URL,key=process.env.SUPABASE_SERVICE_ROLE_KEY,auth=request.headers.get("authorization")||"",token=auth.startsWith("Bearer ")?auth.slice(7):"";
 if(!url||!key||!token)return NextResponse.json({error:"Admin authentication required."},{status:401});
 const db=createClient(url,key,{auth:{persistSession:false,autoRefreshToken:false}});
 const {data:{user},error:authError}=await db.auth.getUser(token);
 if(authError||!user||user.app_metadata?.role!=="admin")return NextResponse.json({error:"Admin access required."},{status:403});
 try{
  const body=await request.json(),source=body.orderSource==="store_orders"?"store_orders":"cod_orders",orderId=String(body.orderId||"");
  const {data:shipment,error}=await db.from("courier_shipments").select("*").eq("order_source",source).eq("order_id",orderId).eq("provider","steadfast").maybeSingle();
  if(error||!shipment?.consignment_id)return NextResponse.json({error:"এই অর্ডারের Steadfast Consignment ID পাওয়া যায়নি।"},{status:404});
  const {data:secret}=await db.from("courier_provider_secrets").select("secret_ciphertext").eq("provider","steadfast").maybeSingle();
  if(!secret?.secret_ciphertext)return NextResponse.json({error:"Steadfast credentials missing."},{status:400});
  const creds=JSON.parse(decryptPixelSecret(secret.secret_ciphertext)) as {apiKey:string;secretKey:string};
  const response=await fetch("https://portal.packzy.com/api/v1/status_with_return_status_by_cid/"+encodeURIComponent(shipment.consignment_id),{headers:{"Api-Key":creds.apiKey,"Secret-Key":creds.secretKey,Accept:"application/json"},cache:"no-store",signal:AbortSignal.timeout(15000)});
  const payload=await response.json().catch(()=>({}));
  if(!response.ok||Number(payload.status)>=400||!payload.delivery_status)return NextResponse.json({error:"Steadfast status পাওয়া যায়নি।",providerResponse:payload},{status:502});
  const status=String(payload.delivery_status);
  await db.from("courier_shipments").update({delivery_status:status,raw_response:payload,last_synced_at:new Date().toISOString(),updated_at:new Date().toISOString()}).eq("id",shipment.id);
  const table=source==="cod_orders"?"cod_orders":"store_orders";
  await db.from(table).update({courier_status:status,courier_updated_at:new Date().toISOString()}).eq("id",orderId);
  return NextResponse.json({ok:true,status,returnStatus:payload.return_status||null});
 }catch(e){return NextResponse.json({error:e instanceof Error?e.message:"Tracking sync failed."},{status:500})}
}
