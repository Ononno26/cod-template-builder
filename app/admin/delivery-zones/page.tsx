"use client";
import {useCallback,useEffect,useState} from "react";
import Link from "next/link";
import {ArrowLeft,LoaderCircle,Plus,RefreshCw,Save,ShieldCheck} from "lucide-react";
import {getSupabaseClient} from "@/lib/supabase";

type Zone={id:string;name:string;charge:number;free_delivery_threshold:number|null;is_active:boolean;sort_order:number};
export default function DeliveryZonesAdmin(){
 const [zones,setZones]=useState<Zone[]>([]);
 const [loading,setLoading]=useState(true);
 const [busy,setBusy]=useState(false);
 const [isAdmin,setIsAdmin]=useState(false);
 const [error,setError]=useState("");
 const [message,setMessage]=useState("");
 const [editing,setEditing]=useState<string|null>(null);
 const [name,setName]=useState("");
 const [charge,setCharge]=useState("");
 const [sortOrder,setSortOrder]=useState("0");const [freeThreshold,setFreeThreshold]=useState("");
 const load=useCallback(async()=>{
  setLoading(true);setError("");
  try{
   const supabase=getSupabaseClient();
   const {data:{user},error:authError}=await supabase.auth.getUser();
   if(authError)throw authError;
   const allowed=user?.app_metadata?.role==="admin";
   setIsAdmin(allowed);
   if(!allowed){setZones([]);return}
   const {data,error}=await supabase.from("delivery_zones").select("*").order("sort_order").order("name");
   if(error)throw error;
   setZones((data||[]) as Zone[]);
  }catch(e){setError(e instanceof Error?e.message:"Delivery Zone লোড করা যায়নি।")}
  finally{setLoading(false)}
 },[]);
 useEffect(()=>{void load()},[load]);
 const reset=()=>{setEditing(null);setName("");setCharge("");setSortOrder("0");setFreeThreshold("")};
 const save=async()=>{
  const amount=Number(charge);
  const threshold=freeThreshold.trim()===""?null:Number(freeThreshold);if(name.trim().length<2||!Number.isFinite(amount)||amount<0||(threshold!==null&&(!Number.isFinite(threshold)||threshold<0))){setError("জোনের নাম, চার্জ এবং সঠিক Free Delivery Threshold দিন।");return}
  setBusy(true);setError("");setMessage("");
  try{
   const values={name:name.trim(),charge:amount,free_delivery_threshold:threshold,sort_order:Number(sortOrder)||0,updated_at:new Date().toISOString()};
   const query=getSupabaseClient().from("delivery_zones");
   const result=editing?await query.update(values).eq("id",editing):await query.insert(values);
   if(result.error)throw result.error;
   reset();setMessage("Delivery Zone সংরক্ষণ হয়েছে।");await load();
  }catch(e){setError(e instanceof Error?e.message:"সংরক্ষণ করা যায়নি।")}
  finally{setBusy(false)}
 };
 const edit=(zone:Zone)=>{setEditing(zone.id);setName(zone.name);setCharge(String(zone.charge));setSortOrder(String(zone.sort_order));setFreeThreshold(zone.free_delivery_threshold===null?"":String(zone.free_delivery_threshold))};
 const toggle=async(zone:Zone)=>{
  setBusy(true);setError("");setMessage("");
  try{const {error}=await getSupabaseClient().from("delivery_zones").update({is_active:!zone.is_active,updated_at:new Date().toISOString()}).eq("id",zone.id);if(error)throw error;setMessage(zone.is_active?"জোনটি Disable করা হয়েছে।":"জোনটি Enable করা হয়েছে।");await load()}
  catch(e){setError(e instanceof Error?e.message:"জোনের অবস্থা পরিবর্তন করা যায়নি।")}
  finally{setBusy(false)}
 };
 return <main className="min-h-screen bg-[#f3f5f5]">
  <header className="border-b bg-white"><div className="mx-auto flex h-16 max-w-4xl items-center px-4"><Link href="/dashboard" className="flex items-center gap-2 text-sm font-bold"><ArrowLeft size={17}/> Dashboard</Link></div></header>
  <section className="mx-auto max-w-4xl px-4 py-7">
   <div className="flex items-center gap-3"><span className="grid size-11 place-items-center rounded-xl bg-teal-50 text-teal-800"><ShieldCheck size={22}/></span><div><p className="text-[10px] font-bold uppercase tracking-widest text-teal-700">Admin Settings</p><h1 className="text-2xl font-extrabold">Delivery Zones & Charges</h1></div></div>
   {error&&<p role="alert" className="mt-4 rounded-lg bg-red-50 p-3 text-xs text-red-700">{error}</p>}
   {message&&<p role="status" className="mt-4 rounded-lg bg-teal-50 p-3 text-xs text-teal-800">{message}</p>}
   {loading?<div className="flex justify-center gap-2 py-16 text-sm text-slate-500"><LoaderCircle className="animate-spin"/> লোড হচ্ছে...</div>:!isAdmin?<div className="mt-6 rounded-xl border bg-white p-6 text-center"><ShieldCheck className="mx-auto text-amber-600" size={30}/><h2 className="mt-3 font-bold">Admin Access প্রয়োজন</h2><p className="mt-2 text-sm leading-6 text-slate-500">এই প্যানেল শুধু Supabase App Metadata-তে role=admin নির্ধারিত অ্যাকাউন্ট ব্যবহার করতে পারবে।</p></div>:<>
    <div className="mt-6 rounded-2xl border bg-white p-4 shadow-sm"><h2 className="font-extrabold">{editing?"Delivery Zone Edit":"নতুন Delivery Zone যোগ করুন"}</h2><div className="mt-4 grid gap-3 sm:grid-cols-3"><label className="text-xs font-bold">Zone Name<input value={name} onChange={e=>setName(e.target.value)} placeholder="যেমন: Inside Dhaka" className="mt-1 w-full rounded-lg border px-3 py-2.5 text-sm font-normal"/></label><label className="text-xs font-bold">Delivery Charge (৳)<input type="number" min="0" step="0.01" value={charge} onChange={e=>setCharge(e.target.value)} placeholder="80" className="mt-1 w-full rounded-lg border px-3 py-2.5 text-sm font-normal"/></label><label className="text-xs font-bold">Display Order<input type="number" value={sortOrder} onChange={e=>setSortOrder(e.target.value)} className="mt-1 w-full rounded-lg border px-3 py-2.5 text-sm font-normal"/></label><label className="text-xs font-bold">Free Delivery Threshold (৳)<input type="number" min="0" value={freeThreshold} onChange={e=>setFreeThreshold(e.target.value)} placeholder="Optional" className="mt-1 w-full rounded-lg border px-3 py-2.5 text-sm font-normal"/></label></div><div className="mt-4 flex gap-2"><button disabled={busy} onClick={()=>void save()} className="inline-flex items-center gap-2 rounded-lg bg-teal-700 px-4 py-2.5 text-xs font-bold text-white disabled:opacity-50"><Save size={14}/>{busy?"Saving...":"Save Zone"}</button>{editing&&<button onClick={reset} className="rounded-lg border px-4 py-2.5 text-xs font-bold">Cancel</button>}</div></div>
    <div className="mt-6 flex items-center justify-between"><h2 className="font-extrabold">সব Delivery Zone ({zones.length})</h2><button onClick={()=>void load()} className="inline-flex items-center gap-1 text-xs font-bold text-teal-700"><RefreshCw size={13}/> Refresh</button></div>
    <div className="mt-3 grid gap-3">{zones.map(zone=><article key={zone.id} className="flex flex-wrap items-center justify-between gap-3 rounded-xl border bg-white p-4"><div><div className="flex items-center gap-2"><h3 className="font-bold">{zone.name}</h3><span className={"rounded-full px-2 py-1 text-[10px] font-bold "+(zone.is_active?"bg-teal-50 text-teal-800":"bg-slate-100 text-slate-500")}>{zone.is_active?"Active":"Disabled"}</span></div><p className="mt-1 text-sm font-extrabold text-teal-800">৳{Number(zone.charge).toLocaleString("en-BD")}</p>{zone.free_delivery_threshold!==null&&<p className="text-[10px] text-emerald-700">৳{Number(zone.free_delivery_threshold).toLocaleString("en-BD")}+ হলে Free Delivery</p>}<p className="text-[10px] text-slate-400">Display order: {zone.sort_order}</p></div><div className="flex gap-2"><button disabled={busy} onClick={()=>edit(zone)} className="rounded-lg border px-3 py-2 text-xs font-bold">Edit</button><button disabled={busy} onClick={()=>void toggle(zone)} className="rounded-lg border px-3 py-2 text-xs font-bold">{zone.is_active?"Disable":"Enable"}</button></div></article>)}</div>
    <div className="mt-5 rounded-xl bg-amber-50 p-3 text-xs leading-5 text-amber-900">Checkout-এ শুধু Active Zone দেখানো হবে। চার্জ ডেটাবেস থেকে পুনরায় যাচাই করে অর্ডারে সংরক্ষণ করা হয়, তাই গ্রাহকের ব্রাউজার থেকে পাঠানো চার্জ গ্রহণ করা হয় না।</div>
   </>}
  </section>
 </main>;
}
