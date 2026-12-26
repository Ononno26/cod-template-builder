import {NextRequest,NextResponse} from "next/server";
import {createClient} from "@supabase/supabase-js";
import {timingSafeEqual,createHash} from "node:crypto";
import {decryptPixelSecret} from "@/lib/pixel-credentials";
export const runtime="nodejs";
const digest=(value:string)=>createHash("sha256").update(value).digest();
export async function POST(request:NextRequest){
 try{
  const url=process.env.NEXT_PUBLIC_SUPABASE_URL,key=process.env.SUPABASE_SERVICE_ROLE_KEY;
  if(!url||!key)return NextResponse.json({status:"error",message:"Webhook service unavailable."},{status:503});
  const db=createClient(url,key,{auth:{persistSession:false,autoRefreshToken:false}});
  const auth=request.headers.get("authorization")||"";
  const bearer=auth.startsWith("Bearer ")?auth.slice(7):"";
  if(!bearer)return NextResponse.json({status:"error",message:"Unauthorized."},{status:401});
  const {data:secret}=await db.from("courier_provider_secrets").select("secret_ciphertext").eq("provider","steadfast").maybeSingle();
  if(!secret?.secret_ciphertext)return NextResponse.json({status:"error",message:"Credentials unavailable."},{status:401});
  const creds=JSON.parse(decryptPixelSecret(secret.secret_ciphertext)) as {apiKey:string;secretKey:string};
  if(!timingSafeEqual(digest(bearer),digest(creds.apiKey)))return NextResponse.json({status:"error",message:"Unauthorized."},{status:401});
  const body=await request.json();
  const invoice=String(body.invoice||"").slice(0,120);
  const consignmentId=String(body.consignment_id||"");
  const notification=String(body.notification_type||"");
  if(!invoice||!consignmentId||!["delivery_status","tracking_update"].includes(notification))return NextResponse.json({status:"error",message:"Invalid webhook payload."},{status:400});
  const {data:shipment,error}=await db.from("courier_shipments").select("id,order_source,order_id,consignment_id").eq("provider","steadfast").eq("invoice",invoice).maybeSingle();
  if(error||!shipment)return NextResponse.json({status:"error",message:"Shipment not found."},{status:404});
  if(shipment.consignment_id&&shipment.consignment_id!==consignmentId)return NextResponse.json({status:"error",message:"Consignment mismatch."},{status:409});
  const deliveryStatus=notification==="delivery_status"?String(body.status||"").toLowerCase():null;
  const patch:any={raw_response:body,last_synced_at:new Date().toISOString(),updated_at:new Date().toISOString()};
  if(deliveryStatus)patch.delivery_status=deliveryStatus;
  const {error:updateError}=await db.from("courier_shipments").update(patch).eq("id",shipment.id);
  if(updateError)return NextResponse.json({status:"error",message:"Could not update shipment."},{status:500});
  if(deliveryStatus){
   const table=shipment.order_source==="store_orders"?"store_orders":"cod_orders";
   await db.from(table).update({courier_status:deliveryStatus,courier_updated_at:new Date().toISOString()}).eq("id",shipment.order_id);
  }
  return NextResponse.json({status:"success",message:"Webhook received successfully."});
 }catch{return NextResponse.json({status:"error",message:"Webhook processing failed."},{status:500})}
}
