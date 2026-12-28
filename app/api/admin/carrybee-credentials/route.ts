import {NextRequest,NextResponse} from "next/server";
import {createClient} from "@supabase/supabase-js";
import {decryptPixelSecret,encryptPixelSecret} from "@/lib/pixel-credentials";
export const runtime="nodejs";
async function adminClient(request:NextRequest){
 const url=process.env.NEXT_PUBLIC_SUPABASE_URL,serviceKey=process.env.SUPABASE_SERVICE_ROLE_KEY;
 const auth=request.headers.get("authorization")||"",token=auth.startsWith("Bearer ")?auth.slice(7):"";
 if(!url||!serviceKey||!token)return {error:NextResponse.json({error:"Admin authentication required."},{status:401})};
 const db=createClient(url,serviceKey,{auth:{persistSession:false,autoRefreshToken:false}});
 const {data:{user},error}=await db.auth.getUser(token);
 if(error||!user||user.app_metadata?.role!=="admin")return {error:NextResponse.json({error:"Admin access required."},{status:403})};
 return {db,user};
}
type Credentials={clientId:string;clientSecret:string;clientContext:string;storeId:string;environment:"production"|"sandbox"};
export async function GET(request:NextRequest){
 const result=await adminClient(request);if("error" in result)return result.error;
 const {data,error}=await result.db.from("courier_provider_secrets").select("updated_at").eq("provider","carrybee").maybeSingle();
 if(error)return NextResponse.json({error:"CarryBee credential status unavailable."},{status:500});
 return NextResponse.json({configured:Boolean(data),updatedAt:data?.updated_at||null});
}
export async function POST(request:NextRequest){
 const result=await adminClient(request);if("error" in result)return result.error;
 try{
  const body=await request.json();
  const {data:stored,error:readError}=await result.db.from("courier_provider_secrets").select("secret_ciphertext").eq("provider","carrybee").maybeSingle();
  if(readError)return NextResponse.json({error:"Credential status unavailable."},{status:500});
  if(body.action==="test"){
   if(!stored?.secret_ciphertext)return NextResponse.json({error:"আগে CarryBee credentials সংরক্ষণ করুন।"},{status:400});
   const c=JSON.parse(decryptPixelSecret(stored.secret_ciphertext)) as Credentials;
   const base=c.environment==="sandbox"?"https://sandbox.carrybee.com":"https://developers.carrybee.com";
   const response=await fetch(base+"/api/v2/cities",{headers:{"Client-ID":c.clientId,"Client-Secret":c.clientSecret,"Client-Context":c.clientContext,Accept:"application/json"},cache:"no-store",signal:AbortSignal.timeout(15000)});
   const payload=await response.json().catch(()=>({}));
   if(!response.ok||payload.success===false)return NextResponse.json({error:String(payload.message||"CarryBee API connection failed. Credentials ও API access যাচাই করুন।")},{status:400});
   return NextResponse.json({ok:true,message:"CarryBee API connection successful."});
  }
  const credentials:Credentials={clientId:String(body.clientId||"").trim(),clientSecret:String(body.clientSecret||"").trim(),clientContext:String(body.clientContext||"").trim(),storeId:String(body.storeId||"").trim(),environment:body.environment==="sandbox"?"sandbox":"production"};
  if(credentials.clientId.length<3||credentials.clientSecret.length<8||credentials.clientContext.length<3||credentials.storeId.length<1)return NextResponse.json({error:"Client ID, Client Secret, Client Context এবং Store ID দিন।"},{status:400});
  const ciphertext=encryptPixelSecret(JSON.stringify(credentials));
  const {error}=await result.db.from("courier_provider_secrets").upsert({provider:"carrybee",secret_ciphertext:ciphertext,updated_at:new Date().toISOString(),updated_by:result.user.id},{onConflict:"provider"});
  if(error)return NextResponse.json({error:"CarryBee credentials সংরক্ষণ করা যায়নি।"},{status:500});
  return NextResponse.json({ok:true,configured:true});
 }catch(e){return NextResponse.json({error:e instanceof Error?e.message:"CarryBee credential operation failed."},{status:500})}
}
export async function DELETE(request:NextRequest){
 const result=await adminClient(request);if("error" in result)return result.error;
 const {error}=await result.db.from("courier_provider_secrets").delete().eq("provider","carrybee");
 if(error)return NextResponse.json({error:"CarryBee credentials remove failed."},{status:500});
 return NextResponse.json({ok:true,configured:false});
}
