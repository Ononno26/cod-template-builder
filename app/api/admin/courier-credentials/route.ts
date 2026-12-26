import {NextRequest,NextResponse} from "next/server";
import {createClient} from "@supabase/supabase-js";
import {decryptPixelSecret,encryptPixelSecret} from "@/lib/pixel-credentials";
export const runtime="nodejs";
async function adminClient(request:NextRequest){
 const url=process.env.NEXT_PUBLIC_SUPABASE_URL,serviceKey=process.env.SUPABASE_SERVICE_ROLE_KEY;
 const authHeader=request.headers.get("authorization")||"",token=authHeader.startsWith("Bearer ")?authHeader.slice(7):"";
 if(!url||!serviceKey||!token)return {error:NextResponse.json({error:"Admin authentication required."},{status:401})};
 const db=createClient(url,serviceKey,{auth:{persistSession:false,autoRefreshToken:false}});
 const {data:{user},error}=await db.auth.getUser(token);
 if(error||!user||user.app_metadata?.role!=="admin")return {error:NextResponse.json({error:"Admin access required."},{status:403})};
 return {db,user};
}
export async function GET(request:NextRequest){
 const result=await adminClient(request);if("error" in result)return result.error;
 const {data,error}=await result.db.from("courier_provider_secrets").select("updated_at").eq("provider","steadfast").maybeSingle();
 if(error)return NextResponse.json({error:"Courier credential status unavailable."},{status:500});
 return NextResponse.json({configured:Boolean(data),updatedAt:data?.updated_at||null});
}
export async function POST(request:NextRequest){
 const result=await adminClient(request);if("error" in result)return result.error;
 try{
  const body=await request.json();
  const {data:stored,error:readError}=await result.db.from("courier_provider_secrets").select("secret_ciphertext").eq("provider","steadfast").maybeSingle();
  if(readError)return NextResponse.json({error:"Credential status unavailable."},{status:500});
  if(body.action==="test"){
   if(!stored?.secret_ciphertext)return NextResponse.json({error:"আগে Steadfast API Key ও Secret Key সংরক্ষণ করুন।"},{status:400});
   const credentials=JSON.parse(decryptPixelSecret(stored.secret_ciphertext)) as {apiKey:string;secretKey:string};
   const response=await fetch("https://portal.packzy.com/api/v1/get_balance",{headers:{"Api-Key":credentials.apiKey,"Secret-Key":credentials.secretKey,Accept:"application/json"},cache:"no-store",signal:AbortSignal.timeout(15000)});
   const payload=await response.json().catch(()=>({}));
   if(!response.ok||Number(payload.status)!==200||payload.current_balance===undefined)return NextResponse.json({error:"Steadfast API connection failed. API Key ও Secret Key যাচাই করুন।"},{status:400});
   return NextResponse.json({ok:true,balance:payload});
  }
  const apiKey=String(body.apiKey||"").trim(),secretKey=String(body.secretKey||"").trim();
  if(apiKey.length<8||apiKey.length>256||secretKey.length<8||secretKey.length>256)return NextResponse.json({error:"সঠিক Steadfast API Key এবং Secret Key দিন।"},{status:400});
  const ciphertext=encryptPixelSecret(JSON.stringify({apiKey,secretKey}));
  const {error}=await result.db.from("courier_provider_secrets").upsert({provider:"steadfast",secret_ciphertext:ciphertext,updated_at:new Date().toISOString(),updated_by:result.user.id},{onConflict:"provider"});
  if(error)return NextResponse.json({error:"Courier credentials সংরক্ষণ করা যায়নি।"},{status:500});
  return NextResponse.json({ok:true,configured:true});
 }catch(e){return NextResponse.json({error:e instanceof Error?e.message:"Courier credential operation failed."},{status:500})}
}
export async function DELETE(request:NextRequest){
 const result=await adminClient(request);if("error" in result)return result.error;
 const {error}=await result.db.from("courier_provider_secrets").delete().eq("provider","steadfast");
 if(error)return NextResponse.json({error:"Credentials remove failed."},{status:500});
 return NextResponse.json({ok:true,configured:false});
}
