"use client";
import {useCallback,useEffect,useMemo,useState} from "react";
import Link from "next/link";
import {useRouter} from "next/navigation";
import {ArrowLeft,LoaderCircle,RefreshCw,Search,ShoppingBag,ChevronDown,ChevronUp,Phone,MapPin,Package,Truck,AlertCircle,ShieldCheck} from "lucide-react";
import {getSupabaseClient} from "@/lib/supabase";

type Item={id:string;product_name:string;variant_name:string|null;quantity:number;unit_price:number;line_total:number|null};
type Order={id:string;order_number:string;store_id:string;customer_name:string;customer_phone:string;customer_address:string;payment_method:string;subtotal:number;delivery_charge:number;total_amount:number;status:string;customer_note:string|null;created_at:string;courier_provider:string|null;courier_tracking_id:string|null;courier_tracking_url:string|null;courier_status:string|null;seller_stores?:{store_name:string;slug:string}|{store_name:string;slug:string}[]|null;delivery_zones?:{name:string}|{name:string}[]|null;store_order_items:Item[]};
const statuses=["pending","confirmed","processing","shipped","delivered","cancelled"];
const labels:Record<string,string>={pending:"নতুন অর্ডার",confirmed:"কনফার্মড",processing:"প্রসেসিং",shipped:"শিপড",delivered:"ডেলিভার্ড",cancelled:"ক্যানসেলড"};
const money=(n:number)=>"৳"+Number(n||0).toLocaleString("en-BD",{maximumFractionDigits:2});
const relation=<T,>(value:T|T[]|null|undefined):T|undefined=>Array.isArray(value)?value[0]:value||undefined;
const statusTone=(s:string)=>s==="delivered"?"bg-emerald-100 text-emerald-800":s==="cancelled"?"bg-rose-100 text-rose-700":s==="pending"?"bg-amber-100 text-amber-800":s==="shipped"?"bg-blue-100 text-blue-800":"bg-violet-100 text-violet-800";

export default function OrdersPage(){
 const router=useRouter();
 const [rows,setRows]=useState<Order[]>([]);
 const [loading,setLoading]=useState(true);
 const [error,setError]=useState("");
 const [notice,setNotice]=useState("");
 const [busy,setBusy]=useState("");
 const [query,setQuery]=useState("");
 const [filter,setFilter]=useState("all");
 const [expanded,setExpanded]=useState<string|null>(null);
 const [scoreBusy,setScoreBusy]=useState("");
 const [scoreResults,setScoreResults]=useState<Record<string,any>>({});
 const [scoreErrors,setScoreErrors]=useState<Record<string,string>>({});
 const [courierDrafts,setCourierDrafts]=useState<Record<string,{provider:string;trackingId:string;trackingUrl:string;status:string}>>({});

 const load=useCallback(async()=>{
  setLoading(true);setError("");setNotice("");
  try{
   const supabase=getSupabaseClient();
   const {data:{session}}=await supabase.auth.getSession();
   if(!session){router.replace("/login?next=/dashboard/orders");return}
   const response=await fetch("/api/admin/orders?status="+encodeURIComponent(filter),{headers:{Authorization:"Bearer "+session.access_token},cache:"no-store"});
   const result=await response.json();
   if(response.status===401){router.replace("/login?next=/dashboard/orders");return}
   if(!response.ok)throw new Error(result.error||"অর্ডার লোড করা যায়নি।");
   setRows((result.orders||[]) as Order[]);
  }catch(e){setError(e instanceof Error?e.message:"অর্ডার লোড করা যায়নি।")}
  finally{setLoading(false)}
 },[filter,router]);

 useEffect(()=>{void load()},[load]);

 const checkDeliveryScore=async(order:Order)=>{
  setScoreBusy(order.id);setScoreErrors(old=>({...old,[order.id]:""}));
  try{
   const {data:{session}}=await getSupabaseClient().auth.getSession();
   if(!session)throw new Error("আবার Admin Panel-এ লগইন করুন।");
   const response=await fetch("/api/admin/delivery-score",{method:"POST",headers:{Authorization:"Bearer "+session.access_token,"Content-Type":"application/json"},body:JSON.stringify({phone:order.customer_phone})});
   const result=await response.json();
   if(!response.ok)throw new Error(result.error||"Delivery Score পাওয়া যায়নি।");
   setScoreResults(old=>({...old,[order.id]:result.data}));
  }catch(e){setScoreErrors(old=>({...old,[order.id]:e instanceof Error?e.message:"Score check করা যায়নি।"}))}
  finally{setScoreBusy("")}
 };
 const updateStatus=async(order:Order,status:string)=>{
  setBusy(order.id);setError("");setNotice("");
  try{
   const supabase=getSupabaseClient();
   const {data:{session}}=await supabase.auth.getSession();
   if(!session)throw new Error("আবার Admin Panel-এ লগইন করুন।");
   const response=await fetch("/api/admin/orders",{method:"PATCH",headers:{Authorization:"Bearer "+session.access_token,"Content-Type":"application/json"},body:JSON.stringify({orderId:order.id,status})});
   const result=await response.json();
   if(!response.ok)throw new Error(result.error||"Status আপডেট হয়নি।");
   setRows(old=>old.map(row=>row.id===order.id?{...row,status}:row));
   setNotice(result.stockWarning||"অর্ডারের Status আপডেট হয়েছে।");
  }catch(e){setError(e instanceof Error?e.message:"Status আপডেট হয়নি।")}
  finally{setBusy("")}
 };

 const bookSteadfast=async(order:Order)=>{if(order.courier_tracking_id){setError("এই অর্ডারে ইতিমধ্যে Consignment ID আছে।");return}setBusy(order.id);setError("");setNotice("");try{const {data:{session}}=await getSupabaseClient().auth.getSession();if(!session)throw new Error("আবার Admin Panel-এ লগইন করুন।");const response=await fetch("/api/admin/couriers/book",{method:"POST",headers:{Authorization:"Bearer "+session.access_token,"Content-Type":"application/json"},body:JSON.stringify({orderId:order.id,orderSource:"store_orders"})});const result=await response.json();if(!response.ok)throw new Error(result.error||"Steadfast booking করা যায়নি।");const shipment=result.shipment||{},trackingId=String(shipment.consignmentId||shipment.consignment_id||shipment.trackingId||"");const trackingUrl=String(shipment.trackingUrl||order.courier_tracking_url||"");const status=String(shipment.status||shipment.delivery_status||"in_review");if(!trackingId)throw new Error("Booking response এসেছে, কিন্তু Consignment ID পাওয়া যায়নি। Merchant Panel-এ invoice যাচাই করুন।");setRows(old=>old.map(row=>row.id===order.id?{...row,courier_provider:"steadfast",courier_tracking_id:trackingId,courier_tracking_url:trackingUrl||null,courier_status:status}:row));setCourierDrafts(old=>({...old,[order.id]:{provider:"steadfast",trackingId,trackingUrl,status}}));setNotice("Steadfast parcel বুক হয়েছে। Consignment ID: "+trackingId);}catch(e){setError(e instanceof Error?e.message:"Steadfast booking ব্যর্থ হয়েছে।")}finally{setBusy("")}};
 const bookCarryBee=async(order:Order)=>{if(order.courier_tracking_id){setError("এই অর্ডারে ইতিমধ্যে Consignment ID আছে।");return}setBusy(order.id);setError("");setNotice("");try{const {data:{session}}=await getSupabaseClient().auth.getSession();if(!session)throw new Error("আবার Admin Panel-এ লগইন করুন।");const response=await fetch("/api/admin/couriers/book",{method:"POST",headers:{Authorization:"Bearer "+session.access_token,"Content-Type":"application/json"},body:JSON.stringify({orderId:order.id,orderSource:"store_orders",provider:"carrybee"})});const result=await response.json();if(!response.ok)throw new Error(result.error||"CarryBee booking করা যায়নি।");const shipment=result.shipment||{},trackingId=String(shipment.consignmentId||shipment.consignment_id||shipment.trackingId||"");if(!trackingId)throw new Error("CarryBee response-এ Consignment ID পাওয়া যায়নি।");const trackingUrl=String(shipment.trackingUrl||"");const status=String(shipment.status||"booked");setRows(old=>old.map(row=>row.id===order.id?{...row,courier_provider:"carrybee",courier_tracking_id:trackingId,courier_tracking_url:trackingUrl||null,courier_status:status}:row));setCourierDrafts(old=>({...old,[order.id]:{provider:"carrybee",trackingId,trackingUrl,status}}));setNotice("CarryBee parcel বুক হয়েছে। Consignment ID: "+trackingId);}catch(e){setError(e instanceof Error?e.message:"CarryBee booking ব্যর্থ হয়েছে।")}finally{setBusy("")}};\n const saveCourier=async(order:Order)=>{const draft=courierDrafts[order.id]||{provider:order.courier_provider||"",trackingId:order.courier_tracking_id||"",trackingUrl:order.courier_tracking_url||"",status:order.courier_status||"assigned"};setBusy(order.id);setError("");setNotice("");try{const {data:{session}}=await getSupabaseClient().auth.getSession();if(!session)throw new Error("আবার Admin Panel-এ লগইন করুন।");const response=await fetch("/api/admin/orders",{method:"PATCH",headers:{Authorization:"Bearer "+session.access_token,"Content-Type":"application/json"},body:JSON.stringify({orderId:order.id,courier:{provider:draft.provider,trackingId:draft.trackingId,trackingUrl:draft.trackingUrl,status:draft.status}})});const result=await response.json();if(!response.ok)throw new Error(result.error||"Courier তথ্য সংরক্ষণ হয়নি।");setRows(old=>old.map(row=>row.id===order.id?{...row,courier_provider:draft.provider,courier_tracking_id:draft.trackingId,courier_tracking_url:draft.trackingUrl,courier_status:draft.status}:row));setNotice("Courier assign ও tracking তথ্য সংরক্ষণ হয়েছে।");}catch(e){setError(e instanceof Error?e.message:"Courier তথ্য সংরক্ষণ হয়নি।")}finally{setBusy("")}};
 const visible=useMemo(()=>{
  const q=query.trim().toLowerCase();
  if(!q)return rows;
  return rows.filter(o=>[o.order_number,o.customer_name,o.customer_phone,o.customer_address,relation(o.seller_stores)?.store_name].some(v=>String(v||"").toLowerCase().includes(q)));
 },[rows,query]);
 const counts=useMemo(()=>({all:rows.length,pending:rows.filter(o=>o.status==="pending").length,confirmed:rows.filter(o=>o.status==="confirmed").length,shipped:rows.filter(o=>o.status==="shipped").length,delivered:rows.filter(o=>o.status==="delivered").length,cancelled:rows.filter(o=>o.status==="cancelled").length}),[rows]);

 return <main className="min-h-screen bg-[#f4f6fb] text-slate-900">
  <header className="border-b bg-white"><div className="mx-auto flex h-16 max-w-6xl items-center justify-between px-4"><Link href="/admin" className="flex items-center gap-2 text-sm font-bold"><ArrowLeft size={17}/> Admin Panel</Link><button onClick={()=>void load()} disabled={loading} className="inline-flex items-center gap-2 rounded-lg border px-3 py-2 text-xs font-bold disabled:opacity-50"><RefreshCw size={14} className={loading?"animate-spin":""}/> Refresh</button></div></header>
  <section className="mx-auto max-w-6xl px-4 py-6">
   <div className="flex flex-wrap items-end justify-between gap-3"><div><p className="text-[10px] font-extrabold uppercase tracking-[.2em] text-teal-700">Order management</p><h1 className="mt-1 flex items-center gap-2 text-2xl font-black"><ShoppingBag size={24}/> অর্ডার সার্ভিস</h1><p className="mt-1 text-xs text-slate-500">Storefront থেকে আসা সব অর্ডার এক জায়গায় পরিচালনা করুন।</p></div><div className="rounded-xl border bg-white px-4 py-2 text-right"><p className="text-[10px] text-slate-500">মোট অর্ডার</p><b className="text-xl">{counts.all.toLocaleString("bn-BD")}</b></div></div>
   {error&&<p role="alert" className="mt-4 flex items-center gap-2 rounded-xl bg-rose-50 p-3 text-xs text-rose-700"><AlertCircle size={15}/>{error}</p>}
   {notice&&<p className="mt-4 rounded-xl bg-emerald-50 p-3 text-xs text-emerald-800">{notice}</p>}
   <div className="mt-5 grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-6">{[{id:"all",label:"সব অর্ডার",n:counts.all},{id:"pending",label:"নতুন",n:counts.pending},{id:"confirmed",label:"কনফার্মড",n:counts.confirmed},{id:"shipped",label:"শিপড",n:counts.shipped},{id:"delivered",label:"ডেলিভার্ড",n:counts.delivered},{id:"cancelled",label:"ক্যানসেলড",n:counts.cancelled}].map(x=><button key={x.id} onClick={()=>setFilter(x.id)} className={"rounded-xl border p-3 text-left "+(filter===x.id?"border-teal-700 bg-teal-50":"border-slate-200 bg-white")}><span className="block text-[10px] text-slate-500">{x.label}</span><b className="mt-1 block text-lg">{x.n.toLocaleString("bn-BD")}</b></button>)}</div>
   <div className="mt-4 flex items-center gap-2 rounded-xl border bg-white px-3"><Search size={17} className="text-slate-400"/><input value={query} onChange={e=>setQuery(e.target.value)} placeholder="Order ID, customer name বা phone দিয়ে খুঁজুন..." className="h-12 min-w-0 flex-1 bg-transparent text-sm outline-none"/></div>
   {loading?<div className="flex justify-center py-20 text-sm text-slate-500"><LoaderCircle className="mr-2 animate-spin"/> অর্ডার লোড হচ্ছে...</div>:visible.length===0?<div className="mt-5 rounded-2xl border border-dashed bg-white p-12 text-center text-sm text-slate-500">এই তালিকায় কোনো অর্ডার পাওয়া যায়নি।</div>:<div className="mt-5 space-y-3">{visible.map(o=>{
    const items=o.store_order_items||[];const store=relation(o.seller_stores);const zone=relation(o.delivery_zones);const isOpen=expanded===o.id;
    return <article key={o.id} className="overflow-hidden rounded-2xl border bg-white shadow-sm">
     <button type="button" onClick={()=>setExpanded(isOpen?null:o.id)} className="flex w-full flex-wrap items-center justify-between gap-3 p-4 text-left">
      <div className="min-w-0 flex-1"><div className="flex flex-wrap items-center gap-2"><b className="text-sm">#{o.order_number}</b><span className={"rounded-full px-2 py-1 text-[10px] font-bold "+statusTone(o.status)}>{labels[o.status]||o.status}</span></div><p className="mt-1 truncate text-xs font-semibold text-slate-700">{o.customer_name} · {o.customer_phone}</p><p className="mt-1 text-[10px] text-slate-400">{store?.store_name||"Palicion Store"} · {new Date(o.created_at).toLocaleString("bn-BD")}</p></div>
      <div className="flex items-center gap-3"><div className="text-right"><b className="block text-base text-teal-800">{money(Number(o.total_amount))}</b><span className="text-[10px] text-slate-400">{items.length} পণ্য লাইন</span></div>{isOpen?<ChevronUp size={18}/>:<ChevronDown size={18}/>}</div>
     </button>
     {isOpen&&<div className="border-t bg-slate-50/70 p-4">
      <div className="grid gap-4 md:grid-cols-2">
       <section className="rounded-xl border bg-white p-3"><h3 className="text-xs font-extrabold">Customer Details</h3><p className="mt-2 text-sm font-bold">{o.customer_name}</p><a href={"tel:"+o.customer_phone} className="mt-1 inline-flex items-center gap-2 text-xs font-semibold text-teal-700"><Phone size={13}/>{o.customer_phone}</a><p className="mt-2 flex items-start gap-2 text-xs leading-5 text-slate-600"><MapPin size={14} className="mt-0.5 shrink-0"/>{o.customer_address}</p>{o.customer_note&&<p className="mt-2 rounded-lg bg-amber-50 p-2 text-xs">নোট: {o.customer_note}</p>}<button type="button" onClick={()=>void checkDeliveryScore(o)} disabled={scoreBusy===o.id} className="mt-3 inline-flex items-center gap-2 rounded-lg bg-teal-700 px-3 py-2 text-xs font-bold text-white disabled:opacity-50">{scoreBusy===o.id?<LoaderCircle size={13} className="animate-spin"/>:<ShieldCheck size={13}/>} Check Delivery Score</button>{scoreErrors[o.id]&&<p className="mt-2 text-xs text-rose-600">{scoreErrors[o.id]}</p>}{scoreResults[o.id]&&<div className="mt-3 rounded-lg border border-teal-100 bg-teal-50 p-3"><b className="text-xs">Delivery Score: {String(scoreResults[o.id]?.data?.score??scoreResults[o.id]?.score??"—")}%</b><p className="mt-1 text-xs">Risk Status: {String(scoreResults[o.id]?.data?.status??scoreResults[o.id]?.status??"—")}</p><p className="mt-1 text-[10px] text-slate-600">Total: {String(scoreResults[o.id]?.data?.total_parcel??scoreResults[o.id]?.total_parcel??"—")} · Successful: {String(scoreResults[o.id]?.data?.success_parcel??scoreResults[o.id]?.success_parcel??"—")} · Returned: {String(scoreResults[o.id]?.data?.cancel_parcel??scoreResults[o.id]?.cancel_parcel??"—")}</p><Link href={"/admin/delivery-score?phone="+encodeURIComponent(o.customer_phone)} className="mt-2 inline-block text-[10px] font-bold text-teal-800">Open full report</Link></div>}</section>
       <section className="rounded-xl border bg-white p-3"><h3 className="text-xs font-extrabold">Delivery & Payment</h3><p className="mt-2 text-xs text-slate-600">Zone: {zone?.name||"—"}</p><p className="mt-1 text-xs text-slate-600">Payment: {o.payment_method==="cod"?"Cash on Delivery":o.payment_method}</p><p className="mt-1 text-xs text-slate-600">Courier: {o.courier_provider||"Not assigned"}</p>{o.courier_tracking_id&&<p className="mt-1 text-xs text-slate-600">Tracking ID: {o.courier_tracking_id}</p>}<div className="mt-3 space-y-2 border-t pt-3"><h4 className="text-xs font-extrabold">Courier Entry / Assign</h4><button type="button" disabled={busy===o.id||Boolean(o.courier_tracking_id)} onClick={()=>void bookSteadfast(o)} className="inline-flex w-full items-center justify-center gap-2 rounded-lg bg-emerald-700 px-3 py-2.5 text-xs font-extrabold text-white disabled:opacity-50"><Truck size={14}/>{o.courier_tracking_id?"Parcel Already Booked":"Book Parcel with Steadfast"}</button><p className="text-[10px] leading-4 text-slate-500">এটি Steadfast API ব্যবহার করে সরাসরি parcel তৈরি ও Consignment ID সংরক্ষণ করবে। আগে Admin → Courier Integration-এ credentials save এবং provider enable করুন।</p><button type="button" disabled={busy===o.id||Boolean(o.courier_tracking_id)} onClick={()=>void bookCarryBee(o)} className="inline-flex w-full items-center justify-center gap-2 rounded-lg bg-amber-600 px-3 py-2.5 text-xs font-extrabold text-white disabled:opacity-50"><Truck size={14}/>{o.courier_tracking_id?"Parcel Already Booked":"Book Parcel with CarryBee"}</button><p className="text-[10px] leading-4 text-slate-500">CarryBee API দিয়ে City/Zone address resolve করে parcel booking ও Consignment ID সংরক্ষণ করবে। আগে CarryBee credentials save এবং provider enable করুন।</p>{(()=>{const d=courierDrafts[o.id]||{provider:o.courier_provider||"",trackingId:o.courier_tracking_id||"",trackingUrl:o.courier_tracking_url||"",status:o.courier_status||"assigned"};const set=(patch:Partial<typeof d>)=>setCourierDrafts(old=>({...old,[o.id]:{...d,...patch}}));return <><select value={d.provider} onChange={e=>set({provider:e.target.value})} className="w-full rounded-lg border px-3 py-2 text-xs"><option value="">কুরিয়ার নির্বাচন করুন</option><option value="Steadfast">Steadfast</option><option value="Pathao">Pathao</option><option value="CarryBee">CarryBee</option><option value="Paperfly">Paperfly</option><option value="Other">Other</option></select><input value={d.trackingId} onChange={e=>set({trackingId:e.target.value})} placeholder="Consignment / Tracking ID" className="w-full rounded-lg border px-3 py-2 text-xs"/><input value={d.trackingUrl} onChange={e=>set({trackingUrl:e.target.value})} placeholder="Tracking URL (optional)" className="w-full rounded-lg border px-3 py-2 text-xs"/><select value={d.status} onChange={e=>set({status:e.target.value})} className="w-full rounded-lg border px-3 py-2 text-xs"><option value="assigned">Assigned</option><option value="booked">Booked</option><option value="picked_up">Picked up</option><option value="in_transit">In transit</option><option value="delivered">Delivered</option><option value="returned">Returned</option><option value="cancelled">Cancelled</option></select><button type="button" disabled={busy===o.id||!d.provider} onClick={()=>void saveCourier(o)} className="inline-flex w-full items-center justify-center gap-2 rounded-lg bg-teal-700 px-3 py-2.5 text-xs font-bold text-white disabled:opacity-50">{busy===o.id?<LoaderCircle size={13} className="animate-spin"/>:<Truck size={13}/>} Save Courier Assignment</button></>})()}</div>{o.courier_tracking_url&&<a href={o.courier_tracking_url} target="_blank" rel="noreferrer" className="mt-2 inline-flex items-center gap-1 text-xs font-bold text-teal-700"><Truck size={13}/> Track Shipment</a>}</section>
      </div>
      <section className="mt-3 rounded-xl border bg-white p-3"><h3 className="flex items-center gap-2 text-xs font-extrabold"><Package size={14}/> Ordered Products</h3><div className="mt-2 divide-y">{items.map(item=><div key={item.id} className="flex flex-wrap items-center justify-between gap-2 py-2 text-xs"><span className="min-w-0 flex-1">{item.product_name}{item.variant_name?" · "+item.variant_name:""} × {item.quantity}</span><b>{money(Number(item.line_total??Number(item.unit_price)*Number(item.quantity)))}</b></div>)}</div><div className="mt-2 space-y-1 border-t pt-2 text-xs"><div className="flex justify-between"><span>Subtotal</span><b>{money(Number(o.subtotal))}</b></div><div className="flex justify-between"><span>Delivery Charge</span><b>{money(Number(o.delivery_charge))}</b></div><div className="flex justify-between border-t pt-2 text-sm font-black"><span>Total</span><span className="text-teal-800">{money(Number(o.total_amount))}</span></div></div></section>
      <div className="mt-3 flex flex-wrap items-center justify-between gap-3 rounded-xl border bg-white p-3"><label className="text-xs font-bold">Order Status<select value={o.status} disabled={busy===o.id||o.status==="cancelled"} onChange={e=>void updateStatus(o,e.target.value)} className="ml-2 rounded-lg border px-3 py-2 text-xs disabled:opacity-60">{statuses.map(s=><option key={s} value={s}>{labels[s]}</option>)}</select></label><span className="text-[10px] text-slate-400">Order ID: {o.id.slice(0,8).toUpperCase()}</span>{busy===o.id&&<LoaderCircle size={15} className="animate-spin"/>}</div>
     </div>}
    </article>
   })}</div>}
  </section>
 </main>;
}
