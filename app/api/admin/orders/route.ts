import {NextRequest,NextResponse} from "next/server";
import {createClient} from "@supabase/supabase-js";

export const runtime="nodejs";
const validStatuses=["pending","confirmed","processing","shipped","delivered","cancelled","returned"] as const;
type OrderStatus=typeof validStatuses[number];

async function admin(request:NextRequest){
 const url=process.env.NEXT_PUBLIC_SUPABASE_URL;
 const key=process.env.SUPABASE_SERVICE_ROLE_KEY;
 const auth=request.headers.get("authorization")||"";
 const token=auth.startsWith("Bearer ")?auth.slice(7):"";
 if(!url||!key||!token)return {response:NextResponse.json({error:"Admin authentication required."},{status:401})};
 const db=createClient(url,key,{auth:{persistSession:false,autoRefreshToken:false}});
 const {data:{user},error}=await db.auth.getUser(token);
 if(error||!user||user.app_metadata?.role!=="admin")return {response:NextResponse.json({error:"Admin access required."},{status:403})};
 return {db,user};
}

export async function GET(request:NextRequest){
 const result=await admin(request);
 if("response" in result)return result.response;
 const status=request.nextUrl.searchParams.get("status")||"all";
 const from=request.nextUrl.searchParams.get("from");
 const to=request.nextUrl.searchParams.get("to");
 let query=result.db.from("store_orders").select("id,order_number,store_id,customer_name,customer_phone,customer_address,delivery_zone_id,payment_method,payment_transaction_id,payment_amount,payment_status,payment_verified_at,payment_verified_by,subtotal,delivery_charge,total_amount,status,customer_note,created_at,updated_at,courier_provider,courier_tracking_id,courier_tracking_url,courier_status,seller_stores(store_name,slug),delivery_zones(name),store_order_items(id,product_id,variant_id,product_name,variant_name,quantity,unit_price,line_total)").order("created_at",{ascending:false}).limit(500);
 if(status!=="all"&&validStatuses.includes(status as OrderStatus))query=query.eq("status",status);
 if(from&&/^\\d{4}-\\d{2}-\\d{2}$/.test(from))query=query.gte("created_at",from+"T00:00:00+06:00");
 if(to&&/^\\d{4}-\\d{2}-\\d{2}$/.test(to))query=query.lt("created_at",new Date(Date.parse(to+"T00:00:00+06:00")+86400000).toISOString());
 const {data,error}=await query;
 if(error)return NextResponse.json({error:"অর্ডার লোড করা যায়নি।"},{status:500});
 return NextResponse.json({orders:data||[]});
}

export async function PATCH(request:NextRequest){
 const result=await admin(request);
 if("response" in result)return result.response;
 try{
  const body=await request.json();
  const id=String(body.orderId||"");
  if(body.courier){const c=body.courier as Record<string,unknown>;const provider=String(c.provider||"").trim();const trackingId=String(c.trackingId||"").trim();const trackingUrl=String(c.trackingUrl||"").trim();const courierStatus=String(c.status||"assigned").trim();const allowed=["assigned","booked","picked_up","in_transit","delivered","returned","cancelled"];if(!id||!provider||!allowed.includes(courierStatus))return NextResponse.json({error:"Courier, order ও status সঠিকভাবে দিন।"},{status:400});if(trackingUrl&&!/^https:\/\//i.test(trackingUrl))return NextResponse.json({error:"Tracking URL অবশ্যই https দিয়ে শুরু হতে হবে।"},{status:400});const {data:updated,error:updateError}=await result.db.from("store_orders").update({courier_provider:provider,courier_tracking_id:trackingId||null,courier_tracking_url:trackingUrl||null,courier_status:courierStatus,updated_at:new Date().toISOString()}).eq("id",id).select("id,courier_provider,courier_tracking_id,courier_tracking_url,courier_status").maybeSingle();if(updateError)return NextResponse.json({error:"Courier assignment সংরক্ষণ হয়নি। Database column ও permission যাচাই করুন।"},{status:500});if(!updated)return NextResponse.json({error:"অর্ডার পাওয়া যায়নি।"},{status:404});return NextResponse.json({ok:true,courier:updated});}
  if(Array.isArray(body.orderIds)){
   const ids=[...new Set(body.orderIds.map((v:unknown)=>String(v)).filter((v:string)=>v.length>0))].slice(0,200);
   const status=String(body.status||"") as OrderStatus;
   if(!ids.length||!validStatuses.includes(status))return NextResponse.json({error:"এক বা একাধিক অর্ডার এবং সঠিক Status নির্বাচন করুন।"},{status:400});
   const {data:current,error:readError}=await result.db.from("store_orders").select("id,status").in("id",ids);
   if(readError)return NextResponse.json({error:"নির্বাচিত অর্ডার যাচাই করা যায়নি।"},{status:500});
   let updatedCount=0,skippedCount=0,stockWarning:string|null=null;
   for(const order of current||[]){
    if(order.status==="cancelled"&&status!=="cancelled"){skippedCount++;continue;}
    if(order.status===status){skippedCount++;continue;}
    const {data:updated,error:updateError}=await result.db.from("store_orders").update({status,updated_at:new Date().toISOString()}).eq("id",order.id).eq("status",order.status).select("id").maybeSingle();
    if(updateError){skippedCount++;continue;}
    if(!updated){skippedCount++;continue;}
    updatedCount++;
    if(status==="cancelled"){
     const {data:items,error:itemError}=await result.db.from("store_order_items").select("variant_id,quantity").eq("order_id",order.id).not("variant_id","is",null);
     if(itemError)stockWarning="কিছু বাতিল অর্ডারের স্টক ফেরত দেওয়া যাচাই করা যায়নি।";
     else for(const item of items||[]){const {error:releaseError}=await result.db.rpc("release_store_variant_stock",{p_variant_id:item.variant_id,p_quantity:item.quantity});if(releaseError){stockWarning="এক বা একাধিক অর্ডারের স্টক ফেরত দেওয়া যায়নি।";break;}}
    }
   }
   return NextResponse.json({ok:true,updatedCount,skippedCount,stockWarning});
  }
  const status=String(body.status||"") as OrderStatus;
  if(!id||!validStatuses.includes(status))return NextResponse.json({error:"অর্ডার ও Status সঠিকভাবে নির্বাচন করুন।"},{status:400});
  const {data:current,error:readError}=await result.db.from("store_orders").select("id,status").eq("id",id).maybeSingle();
  if(readError)return NextResponse.json({error:"অর্ডার যাচাই করা যায়নি।"},{status:500});
  if(!current)return NextResponse.json({error:"অর্ডার পাওয়া যায়নি।"},{status:404});
  if(current.status==="cancelled"&&status!=="cancelled")return NextResponse.json({error:"Cancelled অর্ডার পুনরায় চালু করা যাবে না।"},{status:409});
  const {data:updated,error:updateError}=await result.db.from("store_orders").update({status,updated_at:new Date().toISOString()}).eq("id",id).eq("status",current.status).select("id,status,updated_at").maybeSingle();
  if(updateError)return NextResponse.json({error:"অর্ডারের Status আপডেট হয়নি।"},{status:500});
  if(!updated)return NextResponse.json({error:"অন্য একটি অনুরোধে অর্ডারটি পরিবর্তিত হয়েছে। Refresh করে আবার চেষ্টা করুন।"},{status:409});
  let stockWarning:string|null=null;
  if(status==="cancelled"&&current.status!=="cancelled"){
   const {data:items,error:itemError}=await result.db.from("store_order_items").select("variant_id,quantity").eq("order_id",id).not("variant_id","is",null);
   if(itemError)stockWarning="অর্ডার বাতিল হয়েছে, তবে স্টক ফেরত দেওয়া যাচাই করা যায়নি।";
   else for(const item of items||[]){
    const {error:releaseError}=await result.db.rpc("release_store_variant_stock",{p_variant_id:item.variant_id,p_quantity:item.quantity});
    if(releaseError){stockWarning="অর্ডার বাতিল হয়েছে, তবে একটি বা একাধিক ভ্যারিয়েন্টের স্টক ফেরত দেওয়া যায়নি।";break;}
   }
  }
  return NextResponse.json({ok:true,order:updated,stockWarning});
 }catch{return NextResponse.json({error:"Order update failed."},{status:500})}
}
