"use client";
import {useCallback,useEffect,useState} from "react";
import Link from "next/link";
import {useRouter} from "next/navigation";
import {ArrowLeft,LoaderCircle,Plus,Trash2,Tags,GripVertical,Eye,EyeOff} from "lucide-react";
import {getSupabaseClient} from "@/lib/supabase";
import StoreImageUpload from "@/components/store-image-upload";

type Category={id:string;name:string;slug:string;image_url:string|null;sort_order:number;is_active:boolean;product_count:number};
type StoreRow={id:string;store_name:string};
const slugify=(v:string)=>v.toLowerCase().trim().replace(/[^a-z0-9\u0980-\u09ff]+/g,"-").replace(/^-|-$/g,"");

export default function AdminCategoriesPage(){
 const router=useRouter();
 const [store,setStore]=useState<StoreRow|null>(null);
 const [categories,setCategories]=useState<Category[]>([]);\n const [dragId,setDragId]=useState<string|null>(null);
 const [name,setName]=useState("");
 const [image,setImage]=useState("");
 const [loading,setLoading]=useState(true);
 const [saving,setSaving]=useState(false);
 const [error,setError]=useState("");
 const [notice,setNotice]=useState("");
 const load=useCallback(async()=>{
  setLoading(true);setError("");
  try{
   const db=getSupabaseClient();
   const {data:{user}}=await db.auth.getUser();
   if(!user){router.replace("/login?next=/admin/categories");return;}
   const {data:shop,error:se}=await db.from("seller_stores").select("id,store_name").eq("owner_id",user.id).limit(1).maybeSingle();
   if(se)throw se;if(!shop)throw new Error("আগে একটি Store তৈরি করুন।");
   const {data:rows,error:ce}=await db.from("store_categories").select("id,name,slug,image_url,sort_order").eq("store_id",shop.id).order("sort_order");
   if(ce)throw ce;
   setStore(shop as StoreRow);setCategories((rows||[]) as Category[]);
  }catch(e){setError(e instanceof Error?e.message:"ক্যাটাগরি লোড করা যায়নি।");}
  finally{setLoading(false);}
 },[router]);
 useEffect(()=>{void load()},[load]);
 const add=async(e:React.FormEvent)=>{
  e.preventDefault();if(!store||!name.trim())return;
  setSaving(true);setError("");setNotice("");
  try{
   const {data,error:ce}=await getSupabaseClient().from("store_categories").insert({store_id:store.id,name:name.trim(),slug:slugify(name),image_url:image.trim()||null,sort_order:categories.length,is_active:true}).select("id,name,slug,image_url,sort_order,is_active").single();
   if(ce)throw ce;
   setCategories(rows=>[...rows,{...(data as Category),is_active:true,product_count:0}]);setName("");setImage("");setNotice("নতুন ক্যাটাগরি যোগ হয়েছে।");
  }catch(e){setError(e instanceof Error?e.message:"ক্যাটাগরি যোগ করা যায়নি।");}
  finally{setSaving(false);}
 };
 const remove=async(cat:Category)=>{
  if(!window.confirm(cat.name+" ক্যাটাগরি মুছবেন?"))return;
  try{const {error:ce}=await getSupabaseClient().from("store_categories").delete().eq("id",cat.id);if(ce)throw ce;setCategories(rows=>rows.filter(x=>x.id!==cat.id));setNotice("ক্যাটাগরি মুছে ফেলা হয়েছে।");}
  catch(e){setError(e instanceof Error?e.message:"ক্যাটাগরি মুছতে পারেনি।");}
 };
 return <main className="min-h-screen bg-slate-50 p-4 sm:p-6">
  <header className="mx-auto flex max-w-4xl items-center gap-3 rounded-xl border bg-white p-4">
   <Link href="/admin" className="rounded-lg border p-2" aria-label="Back to Admin Panel"><ArrowLeft size={17}/></Link>
   <div><h1 className="text-base font-black">Categories</h1><p className="text-xs text-slate-500">{store?.store_name||"Store category management"}</p></div>
  </header>
  <div className="mx-auto mt-5 max-w-4xl space-y-5">
   {error&&<p role="alert" className="rounded-lg bg-red-50 p-3 text-sm text-red-700">{error}</p>}
   {notice&&<p role="status" className="rounded-lg bg-emerald-50 p-3 text-sm text-emerald-700">{notice}</p>}
   <section className="rounded-2xl border bg-white p-5">
    <h2 className="flex items-center gap-2 font-black"><Plus size={17}/> Add Category</h2>
    <form id="add-category" onSubmit={add} className="mt-4 space-y-3">
     <label className="block text-xs font-bold">Category name<input required value={name} onChange={e=>setName(e.target.value)} placeholder="যেমন: Men's T-Shirt" className="mt-1 w-full rounded-lg border p-3 text-sm font-normal"/></label>
     <StoreImageUpload storeId={store?.id||""} folder="categories" value={image} onChange={setImage} label="Category image (optional)"/>
     <button disabled={saving||!store} className="flex w-full items-center justify-center gap-2 rounded-lg bg-slate-900 px-4 py-3 text-sm font-bold text-white disabled:opacity-50"><Plus size={15}/>{saving?"Adding...":"Add Category"}</button>
    </form>
   </section>
   <section className="rounded-2xl border bg-white p-5">
    <h2 className="flex items-center gap-2 font-black"><Tags size={17}/> All Categories <span className="rounded-full bg-slate-100 px-2 py-0.5 text-xs">{categories.length}</span></h2>
    {loading?<div className="grid min-h-32 place-items-center text-slate-500"><LoaderCircle className="animate-spin"/></div>:categories.length===0?<p className="py-8 text-center text-sm text-slate-500">এখনো কোনো ক্যাটাগরি যোগ করা হয়নি।</p>:<div className="mt-3 divide-y"><p className="pb-2 text-xs text-slate-500">ছবিসহ ক্যাটাগরি · সুইচ দিয়ে চালু/বন্ধ · ধরে টেনে ক্রম পরিবর্তন করুন</p>{categories.map((cat,index)=><div key={cat.id} draggable onDragStart={()=>setDragId(cat.id)} onDragOver={e=>e.preventDefault()} onDrop={async e=>{e.preventDefault();if(!dragId||dragId===cat.id)return;const next=[...categories];const from=next.findIndex(x=>x.id===dragId);const to=next.findIndex(x=>x.id===cat.id);const [moved]=next.splice(from,1);next.splice(to,0,moved);setCategories(next);setDragId(null);try{for(let i=0;i<next.length;i++){const {error}=await getSupabaseClient().from("store_categories").update({sort_order:i}).eq("id",next[i].id);if(error)throw error;}setNotice("ক্যাটাগরির ক্রম সংরক্ষণ হয়েছে।")}catch(e){setError(e instanceof Error?e.message:"ক্রম সংরক্ষণ করা যায়নি।");await load()}}} className={"flex items-center gap-3 py-3 "+(dragId===cat.id?"opacity-40":"")}><span className="cursor-grab touch-none text-slate-400" title="Drag to reorder"><GripVertical size={18}/></span><div className="size-14 shrink-0 overflow-hidden rounded-lg bg-slate-100">{cat.image_url?<img src={cat.image_url} alt={cat.name} className="h-full w-full object-cover"/>:<div className="grid h-full place-items-center text-[10px] text-slate-400">No image</div>}</div><div className="min-w-0 flex-1"><b className="block truncate text-sm">{cat.name}</b><span className="text-xs text-slate-400">/{cat.slug} · {cat.product_count} টি পণ্য</span></div><button type="button" onClick={async()=>{const next=!cat.is_active;setError("");try{const {error}=await getSupabaseClient().from("store_categories").update({is_active:next}).eq("id",cat.id);if(error)throw error;setCategories(rows=>rows.map(x=>x.id===cat.id?{...x,is_active:next}:x));setNotice(next?"ক্যাটাগরি চালু হয়েছে।":"ক্যাটাগরি বন্ধ হয়েছে।")}catch(e){setError(e instanceof Error?e.message:"স্ট্যাটাস পরিবর্তন করা যায়নি।")}}} aria-label={(cat.is_active?"Disable ":"Enable ")+cat.name} aria-pressed={cat.is_active} className={"relative h-7 w-12 shrink-0 rounded-full transition "+(cat.is_active?"bg-teal-600":"bg-slate-300")}><span className={"absolute top-1 size-5 rounded-full bg-white shadow transition-all "+(cat.is_active?"left-6":"left-1")}/></button><span className={"hidden text-[10px] font-bold sm:block "+(cat.is_active?"text-teal-700":"text-slate-400")}>{cat.is_active?"ON":"OFF"}</span><button type="button" onClick={()=>void remove(cat)} aria-label={"Delete "+cat.name} className="rounded-lg p-2 text-red-600 hover:bg-red-50"><Trash2 size={16}/></button></div>)}</div>}
   </section>
  </div>
 </main>;
}
