"use client";
import {useState} from "react";
import Link from "next/link";
import {ArrowLeft,LoaderCircle,Mail,LockKeyhole} from "lucide-react";
import {useRouter} from "next/navigation";
import {getSupabaseClient} from "@/lib/supabase";

export default function LoginPage(){
 const router=useRouter();
 const destination=()=>{const next=new URLSearchParams(window.location.search).get("next");return next&&next.startsWith("/")&&!next.startsWith("//")?next:"/dashboard"};
 const [mode,setMode]=useState<"login"|"signup">("login");
 const [email,setEmail]=useState("");
 const [password,setPassword]=useState("");
 const [busy,setBusy]=useState(false);
 const [message,setMessage]=useState("");
 const [error,setError]=useState("");
 const submit=async(e:React.FormEvent)=>{e.preventDefault();setBusy(true);setError("");setMessage("");try{
  const supabase=getSupabaseClient();
  if(mode==="signup"){
   const {data,error}=await supabase.auth.signUp({email,password,options:{emailRedirectTo:window.location.origin+"/login?confirmed=1"}});
   if(error)throw error;
   if(data.session){router.push(destination());router.refresh()}else setMessage("অ্যাকাউন্ট তৈরি হয়েছে। ইমেইলে পাঠানো confirmation link খুলে অ্যাকাউন্ট নিশ্চিত করুন, তারপর লগইন করুন।");
  }else{
   const {error}=await supabase.auth.signInWithPassword({email,password});if(error)throw error;router.push(destination());router.refresh();
  }
 }catch(err){setError(err instanceof Error?err.message:"অনুরোধটি সম্পন্ন করা যায়নি।")}finally{setBusy(false)}};
 return <main className="grid min-h-screen place-items-center bg-[#f3f5f5] p-4"><div className="w-full max-w-md rounded-2xl border bg-white p-6 shadow-sm sm:p-8"><Link href="/" className="mb-6 inline-flex items-center gap-2 text-xs font-bold text-slate-500"><ArrowLeft size={15}/> টেমপ্লেটে ফিরে যান</Link><p className="text-xs font-bold uppercase tracking-widest text-teal-700">COD Template Builder</p><h1 className="mt-2 text-2xl font-extrabold">{mode==="login"?"আপনার অ্যাকাউন্টে লগইন করুন":"নতুন অ্যাকাউন্ট তৈরি করুন"}</h1><p className="mt-2 text-sm leading-6 text-slate-500">আপনার Landing Page Cloud-এ সংরক্ষণ করতে ইমেইল দিয়ে প্রবেশ করুন।</p><form onSubmit={submit} className="mt-6 space-y-4"><label className="block"><span className="mb-1.5 block text-xs font-bold">ইমেইল ঠিকানা</span><span className="relative block"><Mail size={16} className="absolute left-3 top-3 text-slate-400"/><input type="email" required autoComplete="email" value={email} onChange={e=>setEmail(e.target.value)} placeholder="you@example.com" className="w-full rounded-lg border py-2.5 pl-9 pr-3 text-sm outline-none focus:border-teal-600"/></span></label><label className="block"><span className="mb-1.5 block text-xs font-bold">পাসওয়ার্ড</span><span className="relative block"><LockKeyhole size={16} className="absolute left-3 top-3 text-slate-400"/><input type="password" required minLength={8} autoComplete={mode==="login"?"current-password":"new-password"} value={password} onChange={e=>setPassword(e.target.value)} placeholder="কমপক্ষে ৮ অক্ষর" className="w-full rounded-lg border py-2.5 pl-9 pr-3 text-sm outline-none focus:border-teal-600"/></span></label>{error&&<p role="alert" className="rounded-lg bg-red-50 p-3 text-xs text-red-700">{error}</p>}{message&&<p role="status" className="rounded-lg bg-teal-50 p-3 text-xs leading-5 text-teal-800">{message}</p>}<button disabled={busy} className="flex w-full items-center justify-center gap-2 rounded-lg bg-[#0F766E] py-3 text-sm font-bold text-white disabled:opacity-60">{busy&&<LoaderCircle size={16} className="animate-spin"/ >}{mode==="login"?"লগইন করুন":"অ্যাকাউন্ট তৈরি করুন"}</button></form><p className="mt-5 text-center text-xs text-slate-500">{mode==="login"?"নতুন ব্যবহারকারী?":"আগে থেকেই অ্যাকাউন্ট আছে?"} <button onClick={()=>{setMode(mode==="login"?"signup":"login");setError("");setMessage("")}} className="font-bold text-teal-700">{mode==="login"?"অ্যাকাউন্ট তৈরি করুন":"লগইন করুন"}</button></p></div></main>;
}
