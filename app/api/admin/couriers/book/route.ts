import {NextRequest,NextResponse} from "next/server";
import {createClient} from "@supabase/supabase-js";
import {decryptPixelSecret} from "@/lib/pixel-credentials";
export const runtime="nodejs";
async function adminDb(request:NextRequest){
 const url=process.env.NEXT_PUBLIC_SUPABASE_URL,key=process.env.SUPABASE_SERVICE_ROLE_KEY;
 const auth=request.headers.get("authorization")||"",token=auth.startsWith("Bearer ")?auth.slice(7):"";
 if(!url||!key||!token)return null;
 const db=createClient(url,key,{auth:{persistSession:false,autoRefreshToken:false}});
 const {data:{user},error}=await db.auth.getUser(token);
 return !error&&user?.app_metadata?.role==="admin"?db:null;
}
export async function POST(request:NextRequest){
 const db=await adminDb(request);if(!db)return NextResponse.json({error:"Admin access required."},{status:403});
 try{
  const body=await request.json(),source=body.orderSource==="store_orders"?"store_orders":"cod_orders",orderId=String(body.orderId||"");
  if(!/^[0-9a-f-]{36}$/i.test(orderId))return NextResponse.json({error:"Order ID সঠিক নয়।"},{status:400});
  const requestedProvider=String(body.provider||"steadfast").toLowerCase();
  if(requestedProvider==="carrybee"){
   const {data:cbSecret,error:cbSecretError}=await db.from("courier_provider_secrets").select("secret_ciphertext").eq("provider","carrybee").maybeSingle();
   if(cbSecretError||!cbSecret?.secret_ciphertext)return NextResponse.json({error:"CarryBee Client ID, Client Secret, Client Context ও Store ID আগে সেট করুন।"},{status:400});
   const cb=JSON.parse(decryptPixelSecret(cbSecret.secret_ciphertext)) as {clientId:string;clientSecret:string;clientContext:string;storeId:string;environment:"production"|"sandbox"};
   const {data:cbConfig}=await db.from("courier_integrations").select("is_enabled").eq("provider","carrybee").maybeSingle();
   if(!cbConfig?.is_enabled)return NextResponse.json({error:"Admin Courier Integration থেকে CarryBee Enable করুন।"},{status:409});
   const base=cb.environment==="sandbox"?"https://sandbox.carrybee.com":"https://developers.carrybee.com";
   const headers={"Client-ID":cb.clientId,"Client-Secret":cb.clientSecret,"Client-Context":cb.clientContext,"Content-Type":"application/json",Accept:"application/json"};
   let order:any,items:any[]=[];
   if(source==="cod_orders"){
    const {data,error}=await db.from("cod_orders").select("id,order_number,customer_name,customer_phone,customer_address,total_amount,payment_method,order_items_payload,status,courier_tracking_id").eq("id",orderId).maybeSingle();
    if(error||!data)return NextResponse.json({error:"Order পাওয়া যায়নি।"},{status:404});order=data;items=Array.isArray(data.order_items_payload)?data.order_items_payload:[];
   }else{
    const {data,error}=await db.from("store_orders").select("id,order_number,customer_name,customer_phone,customer_address,total_amount,payment_method,customer_note,status,courier_tracking_id,store_order_items(product_name,variant_name,quantity)").eq("id",orderId).maybeSingle();
    if(error||!data)return NextResponse.json({error:"Store order পাওয়া যায়নি।"},{status:404});order=data;items=data.store_order_items||[];
   }
   if(order.courier_tracking_id)return NextResponse.json({error:"এই অর্ডারে ইতিমধ্যে Tracking ID যুক্ত আছে।",trackingId:order.courier_tracking_id},{status:409});
   const phone=String(order.customer_phone||"").replace(/\\D/g,"").replace(/^88/,"");
   if(!/^01[3-9]\\d{8}$/.test(phone))return NextResponse.json({error:"গ্রাহকের মোবাইল নম্বর সঠিক ১১ সংখ্যার নয়।"},{status:400});
   const address=String(order.customer_address||"").trim();if(address.length<5)return NextResponse.json({error:"ডেলিভারি ঠিকানা অসম্পূর্ণ।"},{status:400});
   const invoice=String(order.order_number||("PAL-"+orderId.slice(0,8))).slice(0,60);
   const {data:existing}=await db.from("courier_shipments").select("consignment_id,tracking_code,delivery_status").eq("order_source",source).eq("order_id",orderId).eq("provider","carrybee").maybeSingle();
   if(existing?.consignment_id)return NextResponse.json({ok:true,alreadyBooked:true,shipment:{consignmentId:existing.consignment_id,trackingCode:existing.tracking_code,status:existing.delivery_status}});
   if(existing?.delivery_status==="booking"||existing?.delivery_status==="booking_unknown")return NextResponse.json({error:"আগের CarryBee booking status যাচাই করুন; duplicate parcel এড়াতে পুনরায় request পাঠানো হয়নি।"},{status:409});
   const parseResponse=await fetch(base+"/api/v2/address-details",{method:"POST",headers,body:JSON.stringify({address}),cache:"no-store",signal:AbortSignal.timeout(15000)});
   const parsed=await parseResponse.json().catch(()=>({}));
   const location=parsed.data||parsed;
   const cityId=Number(location.city_id??location.city?.id),zoneId=Number(location.zone_id??location.zone?.id);
   if(!parseResponse.ok||!cityId||!zoneId)return NextResponse.json({error:"CarryBee ঠিকানা থেকে City ও Zone শনাক্ত করতে পারেনি। Address-এ এলাকা, থানা ও জেলা আরও স্পষ্ট করে দিন।",addressResponse:parsed},{status:422});
   const paymentMethod=String(order.payment_method||"").toLowerCase();
   const collectable=/cod|cash|delivery/.test(paymentMethod)&&!/bkash|nagad|prepaid/.test(paymentMethod)?Math.max(0,Math.round(Number(order.total_amount||0))):0;
   const description=items.map(item=>[item.product_name||item.name,item.variant_name,item.quantity?("x"+item.quantity):""].filter(Boolean).join(" ")).join(", ").slice(0,240)||"Online order";
   const quantity=items.reduce((sum,item)=>sum+Math.max(0,Number(item.quantity)||0),0)||1;
   const reserve=await db.from("courier_shipments").upsert({order_source:source,order_id:orderId,provider:"carrybee",invoice,delivery_status:"booking",last_error:null,updated_at:new Date().toISOString()},{onConflict:"order_source,order_id,provider"});
   if(reserve.error)return NextResponse.json({error:"CarryBee booking record তৈরি করা যায়নি।"},{status:500});
   try{
    const booking=await fetch(base+"/api/v2/orders",{method:"POST",headers,body:JSON.stringify({store_id:Number(cb.storeId)||cb.storeId,merchant_order_id:invoice,recipient_name:String(order.customer_name).slice(0,100),recipient_phone:phone,recipient_address:address,recipient_city:cityId,recipient_zone:zoneId,delivery_type:1,product_type:1,item_weight:500,item_description:description,item_quantity:quantity,collectable_amount:collectable,special_instruction:String(order.customer_note||"").slice(0,200)}),cache:"no-store",signal:AbortSignal.timeout(25000)});
    const payload=await booking.json().catch(()=>({})),data=payload.data||payload.order||payload;
    const trackingId=String(data.consignment_id||data.consignmentId||data.tracking_id||data.tracking_number||data.id||"");
    if(!booking.ok||payload.success===false||!trackingId){const reason=String(payload.message||"CarryBee booking rejected; API response did not include a consignment ID.").slice(0,400);await db.from("courier_shipments").update({delivery_status:"booking_failed",last_error:reason,raw_response:payload,updated_at:new Date().toISOString()}).eq("order_source",source).eq("order_id",orderId).eq("provider","carrybee");return NextResponse.json({error:reason,providerResponse:payload},{status:502})}
    const trackingUrl=base+"/api/v2/orders/track/"+encodeURIComponent(trackingId);
    const courierStatus=String(data.status||data.delivery_status||"booked");
    const {error:saveError}=await db.from("courier_shipments").update({consignment_id:trackingId,tracking_code:String(data.tracking_code||trackingId),delivery_status:courierStatus,raw_response:payload,last_error:null,booked_at:new Date().toISOString(),updated_at:new Date().toISOString()}).eq("order_source",source).eq("order_id",orderId).eq("provider","carrybee");
    if(saveError)throw new Error("CarryBee parcel created but shipment record update failed. Merchant Panel-এ invoice যাচাই করুন।");
    const table=source==="cod_orders"?"cod_orders":"store_orders";
    await db.from(table).update({courier_provider:"carrybee",courier_tracking_id:trackingId,courier_tracking_url:trackingUrl,courier_status:courierStatus,courier_updated_at:new Date().toISOString()}).eq("id",orderId);
    return NextResponse.json({ok:true,shipment:{consignmentId:trackingId,trackingCode:String(data.tracking_code||trackingId),status:courierStatus,invoice,trackingUrl}});
   }catch(e){const reason=e instanceof Error?e.message:"CarryBee request failed.";await db.from("courier_shipments").update({delivery_status:"booking_unknown",last_error:reason,updated_at:new Date().toISOString()}).eq("order_source",source).eq("order_id",orderId).eq("provider","carrybee");return NextResponse.json({error:"CarryBee-এর booking response পাওয়া যায়নি। Merchant Panel-এ invoice যাচাই না করে আবার বুক করবেন না।",detail:reason},{status:502})}
  }
  if(requestedProvider!=="steadfast")return NextResponse.json({error:"এই courier-এর API booking এখনো configure করা হয়নি।"},{status:400});
  const {data:secret,error:secretError}=await db.from("courier_provider_secrets").select("secret_ciphertext").eq("provider","steadfast").maybeSingle();
  if(secretError||!secret?.secret_ciphertext)return NextResponse.json({error:"Steadfast API Key ও Secret Key আগে সেট করুন।"},{status:400});
  const credentials=JSON.parse(decryptPixelSecret(secret.secret_ciphertext)) as {apiKey:string;secretKey:string};
  const {data:providerConfig}=await db.from("courier_integrations").select("is_enabled").eq("provider","steadfast").maybeSingle();
  if(!providerConfig?.is_enabled)return NextResponse.json({error:"Admin Courier Integration থেকে Steadfast Enable করুন।"},{status:409});
  let order:any,items:any[]=[];
  if(source==="cod_orders"){
   const {data,error}=await db.from("cod_orders").select("id,customer_name,customer_phone,customer_address,total_amount,payment_method,order_items_payload,status,courier_tracking_id").eq("id",orderId).maybeSingle();
   if(error||!data)return NextResponse.json({error:"Order পাওয়া যায়নি।"},{status:404});
   order=data;items=Array.isArray(data.order_items_payload)?data.order_items_payload:[];
  }else{
   const {data,error}=await db.from("store_orders").select("id,order_number,customer_name,customer_phone,customer_address,total_amount,payment_method,customer_note,status,courier_tracking_id,store_order_items(product_name,variant_name,quantity)").eq("id",orderId).maybeSingle();
   if(error||!data)return NextResponse.json({error:"Store order পাওয়া যায়নি।"},{status:404});
   order=data;items=data.store_order_items||[];
  }
  if(order.courier_tracking_id)return NextResponse.json({error:"এই অর্ডারে ইতিমধ্যে Tracking ID যুক্ত আছে।",trackingId:order.courier_tracking_id},{status:409});
  const phone=String(order.customer_phone||"").replace(/\D/g,"").replace(/^88/,"");
  if(!/^01[3-9]\d{8}$/.test(phone))return NextResponse.json({error:"গ্রাহকের মোবাইল নম্বর Steadfast-এর জন্য সঠিক ১১ সংখ্যার নয়।"},{status:400});
  const address=String(order.customer_address||"").trim();
  if(address.length<5||address.length>250)return NextResponse.json({error:"ডেলিভারি ঠিকানা ৫ থেকে ২৫০ অক্ষরের মধ্যে হতে হবে।"},{status:400});
  const invoice=(source==="cod_orders"?"COD-":"WEB-")+orderId.replace(/-/g,"").toUpperCase();
  const {data:existing}=await db.from("courier_shipments").select("consignment_id,tracking_code,delivery_status").eq("order_source",source).eq("order_id",orderId).eq("provider","steadfast").maybeSingle();
  if(existing?.consignment_id)return NextResponse.json({ok:true,alreadyBooked:true,shipment:existing});
  if(existing?.delivery_status==="booking")return NextResponse.json({error:"এই অর্ডারের courier booking ইতিমধ্যে processing হচ্ছে। কিছুক্ষণ পর Refresh করুন।"},{status:409});
  if(existing?.delivery_status==="booking_unknown")return NextResponse.json({error:"আগের booking request-এর উত্তর পাওয়া যায়নি। Steadfast Merchant Panel-এ invoice যাচাই না করে আবার বুক করবেন না।"},{status:409});
  const itemDescription=items.map(item=>[item.product_name||item.name,item.variant_name,item.quantity?("x"+item.quantity):""].filter(Boolean).join(" ")).join(", ").slice(0,240);
  const totalLot=items.reduce((sum,item)=>sum+Math.max(0,Number(item.quantity)||0),0)||Math.max(1,Number(order.quantity)||1);
  const paymentMethod=String(order.payment_method||"").toLowerCase();
  const codAmount=/cod|cash|delivery/.test(paymentMethod)&&!/bkash|nagad|prepaid/.test(paymentMethod)?Math.max(0,Math.round(Number(order.total_amount||0))):0;
  const {error:reserveError}=await db.from("courier_shipments").upsert({order_source:source,order_id:orderId,provider:"steadfast",invoice,delivery_status:"booking",last_error:null,updated_at:new Date().toISOString()},{onConflict:"order_source,order_id,provider"});
  if(reserveError)return NextResponse.json({error:"Courier booking record তৈরি করা যায়নি।"},{status:500});
  try{
   const response=await fetch("https://portal.packzy.com/api/v1/create_order",{method:"POST",headers:{"Api-Key":credentials.apiKey,"Secret-Key":credentials.secretKey,"Content-Type":"application/json",Accept:"application/json"},body:JSON.stringify({invoice,recipient_name:String(order.customer_name).slice(0,100),recipient_phone:phone,recipient_address:address,cod_amount:codAmount,note:String(order.customer_note||"").slice(0,240),item_description:itemDescription,total_lot:totalLot,delivery_type:0}),cache:"no-store",signal:AbortSignal.timeout(25000)});
   const payload=await response.json().catch(()=>({}));
   const consignment=payload.consignment||payload.data?.consignment||payload.data||{};
   if(!response.ok||Number(payload.status)>=400||!consignment.consignment_id){
    const reason=String(payload.message||payload.error||"Steadfast booking rejected the request.").slice(0,500);
    await db.from("courier_shipments").update({delivery_status:"booking_failed",last_error:reason,raw_response:payload,updated_at:new Date().toISOString()}).eq("order_source",source).eq("order_id",orderId).eq("provider","steadfast");
    return NextResponse.json({error:reason,providerResponse:payload},{status:502});
   }
   const trackingId=String(consignment.consignment_id),trackingCode=consignment.tracking_code?String(consignment.tracking_code):null;
   const courierStatus=String(consignment.status||"in_review");
   const {data:provider}=await db.from("courier_integrations").select("tracking_url_template").eq("provider","steadfast").maybeSingle();
   const trackingTemplate=String(provider?.tracking_url_template||"");
   const trackingUrl=consignment.tracking_url?String(consignment.tracking_url):trackingTemplate?trackingTemplate.replace("{tracking_id}",encodeURIComponent(trackingId)):null;
   const {error:saveError}=await db.from("courier_shipments").update({consignment_id:trackingId,tracking_code:trackingCode,delivery_status:courierStatus,raw_response:payload,last_error:null,booked_at:new Date().toISOString(),updated_at:new Date().toISOString()}).eq("order_source",source).eq("order_id",orderId).eq("provider","steadfast");
   if(saveError)throw new Error("Parcel created but shipment record update failed. Contact support before retrying.");
   const table=source==="cod_orders"?"cod_orders":"store_orders";
   await db.from(table).update({courier_provider:"steadfast",courier_tracking_id:trackingId,courier_tracking_url:trackingUrl,courier_status:courierStatus,courier_updated_at:new Date().toISOString()}).eq("id",orderId);
   return NextResponse.json({ok:true,shipment:{consignmentId:trackingId,trackingCode,status:courierStatus,invoice,trackingUrl}});
  }catch(e){
   const reason=e instanceof Error?e.message:"Courier request failed.";
   await db.from("courier_shipments").update({delivery_status:"booking_unknown",last_error:reason,updated_at:new Date().toISOString()}).eq("order_source",source).eq("order_id",orderId).eq("provider","steadfast");
   return NextResponse.json({error:"কুরিয়ারের উত্তর পাওয়া যায়নি। একই invoice দিয়ে Steadfast dashboard-এ আগে parcel তৈরি হয়েছে কি না যাচাই করে তারপর Retry করুন।",detail:reason},{status:502});
  }
 }catch(e){return NextResponse.json({error:e instanceof Error?e.message:"Courier booking failed."},{status:500})}
}
