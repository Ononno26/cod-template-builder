import {NextRequest,NextResponse} from "next/server";
import {createClient} from "@supabase/supabase-js";
export const runtime="nodejs";
async function authorize(request:NextRequest){
 const url=process.env.NEXT_PUBLIC_SUPABASE_URL,key=process.env.SUPABASE_SERVICE_ROLE_KEY,auth=request.headers.get("authorization")||"",token=auth.startsWith("Bearer ")?auth.slice(7):"";
 if(!url||!key||!token)return {error:NextResponse.json({error:"Admin authentication required."},{status:401})};
 const db=createClient(url,key,{auth:{persistSession:false,autoRefreshToken:false}});
 const {data:{user},error}=await db.auth.getUser(token);
 if(error||!user||user.app_metadata?.role!=="admin")return {error:NextResponse.json({error:"Admin access required."},{status:403})};
 return {ok:true};
}
const base="https://fraudchecker.smartposbd.com/api/v1";
function normalizePhone(value:string){let p=value.replace(/\D/g,"");if(p.startsWith("8801"))p="0"+p.slice(3);else if(p.startsWith("1")&&p.length===10)p="0"+p;return /^01[3-9]\d{8}$/.test(p)?p:null}
export async function POST(request:NextRequest){
 const auth=await authorize(request);if("error" in auth)return auth.error;
 const key=process.env.FRAUD_CHECKER_API_KEY;if(!key)return NextResponse.json({error:"Delivery Score API Key configure করা হয়নি। Vercel Environment Variables-এ FRAUD_CHECKER_API_KEY যোগ করুন।"},{status:503});
 try{const body=await request.json();const phone=normalizePhone(String(body.phone||""));if(!phone)return NextResponse.json({error:"সঠিক ১১ সংখ্যার বাংলাদেশি মোবাইল নম্বর দিন।"},{status:400});
 const upstream=await fetch(base+"/fraud-check",{method:"POST",headers:{"X-API-KEY":key,"Accept":"application/json","Content-Type":"application/json"},body:JSON.stringify({phone}),cache:"no-store",signal:AbortSignal.timeout(20000)});
 const data=await upstream.json().catch(()=>({message:"Invalid API response"}));
 if(!upstream.ok)return NextResponse.json({error:data.message||data.error||"Delivery Score API request failed.",providerStatus:upstream.status},{status:upstream.status===429?429:upstream.status===401?502:upstream.status===403?502:upstream.status===400?400:502});
 return NextResponse.json({data});
 }catch(e){return NextResponse.json({error:e instanceof Error?e.message:"Delivery Score service unavailable."},{status:502})}
}
export async function GET(request:NextRequest){
 const auth=await authorize(request);if("error" in auth)return auth.error;
 const key=process.env.FRAUD_CHECKER_API_KEY;if(!key)return NextResponse.json({error:"Delivery Score API Key configure করা হয়নি।"},{status:503});
 try{const upstream=await fetch(base+"/quota",{headers:{"X-API-KEY":key,"Accept":"application/json"},cache:"no-store",signal:AbortSignal.timeout(15000)});const data=await upstream.json().catch(()=>({}));if(!upstream.ok)return NextResponse.json({error:data.message||"Quota check failed."},{status:502});return NextResponse.json({data})}catch{return NextResponse.json({error:"Quota service unavailable."},{status:502})}
}