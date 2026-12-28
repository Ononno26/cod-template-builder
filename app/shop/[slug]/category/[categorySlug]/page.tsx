"use client";
import {use,useEffect,useState} from "react";
import {getSupabaseClient} from "@/lib/supabase";
import {trackPixelEvent} from "@/components/marketing-pixel-tracker";
import {ChevronLeft,Search,ShoppingBag,ShoppingCart,X} from "lucide-react";
type Store={id:string;slug:string;store_name:string;logo_url:string|null;theme:Record<string,string>};
type Category={id:string;name:string;slug:string;description:string;image_url:string|null};
type Variant={id:string;product_id:string;name:string;price:number;stock_quantity:number;options:Record<string,string>};
type Product={id:string;name:string;slug:string;price:number;compare_at_price:number|null;image_url:string|null;short_description:string;store_product_variants:Variant[]};
type CartLine={productId:string;variantId:string;quantity:number};
const money=(v:number)=>"৳"+Number(v||0).toLocaleString("en-BD");
export default function StoreCategoryPage({params}:{params:Promise<{slug:string;categorySlug:string}>}){
 const {slug,categorySlug}=use(params);
 const [store,setStore]=useState<Store|null>(null),[category,setCategory]=useState<Category|null>(null),[products,setProducts]=useState<Product[]>([]);
 const [search,setSearch]=useState(""),[loading,setLoading]=useState(true),[error,setError]=useState("");
 const [selected,setSelected]=useState<Product|null>(null),[variantId,setVariantId]=useState(""),[intent,setIntent]=useState<"cart"|"buy">("cart");
 useEffect(()=>{let active=true;(async()=>{try{
  const db=getSupabaseClient();
  const {data:shop,error:se}=await db.from("seller_stores").select("id,slug,store_name,logo_url,theme").eq("slug",slug).eq("is_published",true).maybeSingle();if(se)throw se;if(!shop)throw new Error("স্টোরটি পাওয়া যায়নি।");
  const {data:cat,error:ce}=await db.from("store_categories").select("id,name,slug,description,image_url").eq("store_id",shop.id).eq("slug",categorySlug).eq("is_active",true).maybeSingle();if(ce)throw ce;if(!cat)throw new Error("ক্যাটাগরিটি পাওয়া যায়নি।");
  const {data:items,error:pe}=await db.from("store_products").select("id,name,slug,price,compare_at_price,image_url,short_description").eq("store_id",shop.id).eq("category_id",cat.id).eq("status","published").order("sort_order");if(pe)throw pe;
  const ids=(items||[]).map(p=>p.id);
  const {data:variants,error:ve}=ids.length?await db.from("store_product_variants").select("id,product_id,name,price,stock_quantity,options").in("product_id",ids).eq("is_active",true).order("sort_order"):{data:[],error:null};if(ve)throw ve;
  if(active){setStore(shop as Store);setCategory(cat as Category);setProducts((items||[]).map(p=>({...p,store_product_variants:(variants||[]).filter(v=>v.product_id===p.id) as Variant[]})) as Product[])}
 }catch(e){if(active)setError(e instanceof Error?e.message:"ক্যাটাগরি লোড করা যায়নি।")}finally{if(active)setLoading(false)}})();return()=>{active=false}},[slug,categorySlug]);
 const primary=store?.theme?.primary||"#0f766e";
 const visible=products.filter(p=>p.name.toLowerCase().includes(search.toLowerCase()));
 const openVariant=(p:Product,action:"cart"|"buy")=>{const available=p.store_product_variants.find(v=>v.stock_quantity>0);if(!available){setError(p.name+" বর্তমানে স্টকে নেই।");return}setSelected(p);setVariantId(available.id);setIntent(action);setError("")};
 const confirmVariant=()=>{if(!selected||!variantId)return;const variant=selected.store_product_variants.find(v=>v.id===variantId);if(!variant||variant.stock_quantity<1)return;
  const qty=1;trackPixelEvent("AddToCart",Number(variant.price||selected.price)*qty,"add_"+selected.id+"_"+Date.now(),undefined,{content_ids:[selected.id],content_name:selected.name,content_type:"product",contents:[{id:selected.id,quantity:qty,item_price:Number(variant.price||selected.price)}],num_items:qty});
  let saved:CartLine[]=[];try{saved=JSON.parse(sessionStorage.getItem("palicion-cart-"+slug)||"[]")}catch{}
  const next=intent==="buy"?[{productId:selected.id,variantId:variant.id,quantity:qty}]:[...saved.filter(x=>x.productId!==selected.id),{productId:selected.id,variantId:variant.id,quantity:qty}];
  sessionStorage.setItem("palicion-cart-"+slug,JSON.stringify(next));setSelected(null);
  if(intent==="buy")window.location.assign("/shop/"+slug+"/checkout?productId="+selected.id+"&variantId="+variant.id+"&qty="+qty);else window.location.assign("/shop/"+slug+"?openCart=1");
 };
 if(loading)return <main className="mx-auto max-w-6xl animate-pulse p-5"><div className="h-8 w-40 rounded bg-slate-200"/><div className="mt-6 grid grid-cols-2 gap-3 sm:grid-cols-4">{Array.from({length:8}).map((_,i)=><div key={i} className="aspect-[3/4] rounded-xl bg-slate-200"/>)}</div></main>;
 if(!store||!category)return <main className="grid min-h-screen place-items-center p-6 text-center">{error||"ক্যাটাগরি পাওয়া যায়নি।"}</main>;
 return <main className="min-h-screen bg-slate-50">
  <header className="sticky top-0 z-30 border-b bg-white p-3"><div className="mx-auto flex max-w-6xl items-center gap-3"><a href={"/shop/"+slug} aria-label="স্টোরে ফিরে যান" className="rounded-lg border p-2"><ChevronLeft size={18}/></a>{store.logo_url&&<img src={store.logo_url} alt={store.store_name} className="size-9 object-contain"/>}<a href={"/shop/"+slug} className="font-black">{store.store_name}</a><div className="ml-auto flex items-center rounded-lg border px-2"><Search size={15}/><input value={search} onChange={e=>setSearch(e.target.value)} onKeyDown={e=>{if(e.key==="Enter"&&search.trim())trackPixelEvent("Search",undefined,"search_"+Date.now(),undefined,{search_string:search.trim()})}} placeholder="এই ক্যাটাগরিতে খুঁজুন" className="w-36 px-2 py-2 text-xs outline-none sm:w-56"/></div><a href={"/shop/"+slug+"?openCart=1"} aria-label="কার্ট" className="rounded-lg border p-2"><ShoppingCart size={18}/></a></div></header>
  <section className="mx-auto max-w-6xl px-4 py-6">
   <nav aria-label="Breadcrumb" className="mb-4 flex flex-wrap items-center gap-2 text-xs text-slate-500"><a href={"/shop/"+slug} className="hover:underline">Home</a><span>/</span><span className="font-semibold text-slate-800">{category.name}</span></nav>
   <div className="rounded-2xl bg-white p-5"><p className="text-xs font-bold uppercase tracking-widest text-teal-700">Category</p><h1 className="mt-2 text-2xl font-black">{category.name}</h1>{category.description&&<p className="mt-2 text-sm leading-6 text-slate-600">{category.description}</p>}<p className="mt-2 text-xs text-slate-400">{visible.length} টি পণ্য</p></div>
   {error&&<p role="alert" className="mt-3 rounded-lg bg-red-50 p-3 text-xs text-red-700">{error}</p>}
   {visible.length?<div className="mt-5 grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">{visible.map(p=><article key={p.id} className="overflow-hidden rounded-xl border bg-white shadow-sm">
    <a href={"/shop/"+slug+"/product/"+p.slug} className="block"><div className="aspect-square bg-white">{p.image_url?<img src={p.image_url} alt={p.name} loading="lazy" className="h-full w-full object-contain"/>:<div className="grid h-full place-items-center text-slate-300"><ShoppingBag/></div>}</div><div className="p-3 pb-1"><b className="line-clamp-2 min-h-9 text-xs">{p.name}</b><p className="mt-1 text-sm font-black" style={{color:primary}}>{money(Number(p.price))}</p>{p.compare_at_price&&<del className="text-[10px] text-slate-400">{money(Number(p.compare_at_price))}</del>}<p className="mt-1 line-clamp-2 text-[10px] text-slate-500">{p.short_description}</p></div></a>
    <div className="grid grid-cols-2 gap-1.5 p-2 pt-1"><button type="button" onClick={()=>openVariant(p,"cart")} className="rounded-lg border px-2 py-2 text-[10px] font-bold" style={{borderColor:primary,color:primary}}>Add to Cart</button><button type="button" onClick={()=>openVariant(p,"buy")} className="rounded-lg px-2 py-2 text-[10px] font-bold text-white" style={{background:primary}}>Buy Now</button></div>
   </article>)}</div>:<div className="mt-5 rounded-xl border border-dashed bg-white p-12 text-center text-sm text-slate-500">এই ক্যাটাগরিতে এখনো পণ্য নেই।</div>}
  </section>
  {selected&&<div className="fixed inset-0 z-[60] grid place-items-center bg-slate-950/50 p-4"><div role="dialog" aria-modal="true" aria-label="পণ্যের ভ্যারিয়েন্ট নির্বাচন" className="w-full max-w-sm rounded-2xl bg-white p-5 shadow-2xl"><div className="flex items-start justify-between gap-3"><div><h3 className="text-base font-black">{selected.name}</h3><p className="mt-1 text-xs text-slate-500">অর্ডারের আগে ভ্যারিয়েন্ট নির্বাচন করুন</p></div><button type="button" onClick={()=>setSelected(null)} aria-label="বন্ধ করুন" className="rounded-lg p-2 hover:bg-slate-100"><X size={18}/></button></div><div className="mt-4 space-y-2">{selected.store_product_variants.map(v=><label key={v.id} className={"flex cursor-pointer items-center justify-between rounded-xl border p-3 "+(variantId===v.id?"border-teal-600 bg-teal-50":"")}><span className="flex items-center gap-2 text-sm font-semibold"><input type="radio" name="categorySelectedVariant" checked={variantId===v.id} disabled={v.stock_quantity<1} onChange={()=>setVariantId(v.id)}/>{v.name}</span><span className="text-sm font-bold">{money(Number(v.price||selected.price))} {v.stock_quantity<1&&<small className="text-red-600">Stock out</small>}</span></label>)}</div><button type="button" disabled={!variantId||!selected.store_product_variants.some(v=>v.id===variantId&&v.stock_quantity>0)} onClick={confirmVariant} className="mt-4 w-full rounded-xl px-4 py-3 text-sm font-bold text-white disabled:opacity-40" style={{background:primary}}>{intent==="buy"?"Buy Now":"Add to Cart"}</button></div></div>}
 </main>
}
