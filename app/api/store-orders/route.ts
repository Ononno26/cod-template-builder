import {NextRequest,NextResponse} from "next/server";
import {createClient} from "@supabase/supabase-js";
export const runtime="nodejs";
type ItemInput={productId:string;variantId?:string;quantity:number};
const phonePattern=/^(\+?88)?01[3-9][0-9]{8}$/;
export async function POST(request:NextRequest){
 try{
  const body=await request.json();
  const storeSlug=String(body.storeSlug||"").trim();
  const customerName=String(body.customerName||"").trim();
  const customerPhone=String(body.customerPhone||"").replace(/\s/g,"");
  const customerAddress=String(body.customerAddress||"").trim();
  const deliveryZoneId=String(body.deliveryZoneId||"");
  const paymentMethod=String(body.paymentMethod||"cod");\n  const paymentTransactionId=String(body.paymentTransactionId||"").trim().slice(0,120);\n  const paymentAmount=Number(body.paymentAmount||0);
  const items=Array.isArray(body.items)?body.items as ItemInput[]:[];
  if(!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(storeSlug))return NextResponse.json({error:"স্টোরের ঠিকানা সঠিক নয়।"},{status:400});
  if(customerName.length<2||customerName.length>120||!phonePattern.test(customerPhone)||customerAddress.length<8||customerAddress.length>500)return NextResponse.json({error:"নাম, মোবাইল নম্বর ও সম্পূর্ণ ঠিকানা সঠিকভাবে দিন।"},{status:400});
  if(!items.length||items.length>20||items.some(i=>!i.productId||!Number.isInteger(i.quantity)||i.quantity<1||i.quantity>100))return NextResponse.json({error:"পণ্যের তালিকা সঠিক নয়।"},{status:400});
  const url=process.env.NEXT_PUBLIC_SUPABASE_URL,serviceKey=process.env.SUPABASE_SERVICE_ROLE_KEY;
  if(!url||!serviceKey)return NextResponse.json({error:"Order service এখন প্রস্তুত নয়।"},{status:503});
  const db=createClient(url,serviceKey,{auth:{persistSession:false,autoRefreshToken:false}});
  const {data:store,error:storeError}=await db.from("seller_stores").select("id,settings").eq("slug",storeSlug).eq("is_published",true).maybeSingle();
  if(storeError||!store)return NextResponse.json({error:"স্টোরটি পাওয়া যায়নি।"},{status:404});
  const allowed=Array.isArray(store.settings?.payment_methods)?store.settings.payment_methods:["cod"];
  if(!["cod","bkash","nagad"].includes(paymentMethod)||!allowed.includes(paymentMethod))return NextResponse.json({error:"এই পেমেন্ট পদ্ধতি বর্তমানে চালু নেই।"},{status:400});\n  if(paymentMethod!=="cod"&&(!paymentTransactionId||!Number.isFinite(paymentAmount)||paymentAmount<=0))return NextResponse.json({error:"Transaction ID এবং পরিশোধিত টাকার পরিমাণ দিন।"},{status:400});
  const productIds=[...new Set(items.map(i=>i.productId))];
  const {data:products,error:productError}=await db.from("store_products").select("id,store_id,name,price,status").in("id",productIds).eq("store_id",store.id).eq("status","published");
  if(productError||!products||products.length!==productIds.length)return NextResponse.json({error:"একটি বা একাধিক পণ্য আর পাওয়া যাচ্ছে না।"},{status:409});
  const variantIds=[...new Set(items.map(i=>i.variantId).filter((v):v is string=>Boolean(v)))];
  const {data:variants,error:variantError}=variantIds.length?await db.from("store_product_variants").select("id,product_id,name,price,stock_quantity,is_active").in("id",variantIds):{data:[],error:null};
  if(variantError)return NextResponse.json({error:"পণ্যের ভ্যারিয়েন্ট যাচাই করা যায়নি।"},{status:500});
  const productMap=new Map(products.map(p=>[p.id,p]));
  const variantMap=new Map((variants||[]).map(v=>[v.id,v]));
  const orderLines=[];
  for(const item of items){
   const product=productMap.get(item.productId);if(!product)return NextResponse.json({error:"পণ্যটি পাওয়া যায়নি।"},{status:409});
   const variant=item.variantId?variantMap.get(item.variantId):null;
   if(item.variantId&&(!variant||variant.product_id!==product.id||!variant.is_active))return NextResponse.json({error:"একটি পণ্যের ভ্যারিয়েন্ট আর পাওয়া যাচ্ছে না।"},{status:409});
   if(variant&&Number(variant.stock_quantity)<item.quantity)return NextResponse.json({error:product.name+" এর পর্যাপ্ত স্টক নেই।"},{status:409});
   const unitPrice=Number(variant?.price??product.price);
   orderLines.push({product_id:product.id,variant_id:variant?.id||null,product_name:product.name,variant_name:variant?.name||"",quantity:item.quantity,unit_price:unitPrice,line_total:unitPrice*item.quantity});
  }
  const {data:zone,error:zoneError}=await db.from("delivery_zones").select("id,name,charge,free_delivery_threshold").eq("id",deliveryZoneId).eq("is_active",true).maybeSingle();
  if(zoneError||!zone)return NextResponse.json({error:"ডেলিভারি জোনটি বর্তমানে চালু নেই।"},{status:400});
  const subtotal=orderLines.reduce((sum,line)=>sum+line.line_total,0);
  const deliveryCharge=zone.free_delivery_threshold!==null&&subtotal>=Number(zone.free_delivery_threshold)?0:Number(zone.charge);
  const orderTotal=subtotal+deliveryCharge;\n  if(paymentMethod!=="cod"&&Math.abs(paymentAmount-orderTotal)>0.01)return NextResponse.json({error:"পরিশোধিত টাকার পরিমাণ অর্ডারের মোট টাকার সঙ্গে মিলতে হবে।"},{status:400});\n  const {data:order,error:orderError}=await db.from("store_orders").insert({store_id:store.id,customer_name:customerName,customer_phone:customerPhone,customer_address:customerAddress,delivery_zone_id:zone.id,payment_method:paymentMethod,subtotal,delivery_charge:deliveryCharge,total_amount:orderTotal,payment_transaction_id:paymentMethod==="cod"?null:paymentTransactionId,payment_amount:paymentMethod==="cod"?0:paymentAmount,payment_status:paymentMethod==="cod"?"unpaid":"pending_verification"}).select("id,order_number,total_amount").single();
  if(orderError||!order)return NextResponse.json({error:"অর্ডার তৈরি করা যায়নি। আবার চেষ্টা করুন।"},{status:500});
  const {error:itemInsertError}=await db.from("store_order_items").insert(orderLines.map(line=>({order_id:order.id,product_id:line.product_id,variant_id:line.variant_id,product_name:line.product_name,variant_name:line.variant_name,quantity:line.quantity,unit_price:line.unit_price})));
  if(itemInsertError){await db.from("store_orders").delete().eq("id",order.id);return NextResponse.json({error:"অর্ডারের পণ্য সংরক্ষণ করা যায়নি। আবার চেষ্টা করুন।"},{status:500});}
  const reserved:{variantId:string;quantity:number}[]=[];
  for(const line of orderLines){
   if(!line.variant_id)continue;
   const {data:reservedOk,error:reserveError}=await db.rpc("reserve_store_variant_stock",{p_variant_id:line.variant_id,p_quantity:line.quantity});
   if(reserveError||reservedOk!==true){
    for(const item of reserved)await db.rpc("release_store_variant_stock",{p_variant_id:item.variantId,p_quantity:item.quantity});
    await db.from("store_orders").delete().eq("id",order.id);
    return NextResponse.json({error:"একটি পণ্যের স্টক শেষ হয়ে গেছে। কার্ট আপডেট করে আবার চেষ্টা করুন।"},{status:409});
   }
   reserved.push({variantId:line.variant_id,quantity:line.quantity});
  }
  return NextResponse.json({ok:true,orderId:order.id,orderNumber:order.order_number,totalAmount:Number(order.total_amount)});
 }catch{return NextResponse.json({error:"অর্ডার সম্পন্ন করা যায়নি। আবার চেষ্টা করুন।"},{status:500});}
}
