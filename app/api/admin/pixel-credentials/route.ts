import {NextRequest,NextResponse} from "next/server";
import {createClient} from "@supabase/supabase-js";
import {decryptPixelSecret,encryptPixelSecret} from "@/lib/pixel-credentials";
export const runtime="nodejs";
async function adminClient(request:NextRequest){
 const url=process.env.NEXT_PUBLIC_SUPABASE_URL;
 const serviceKey=process.env.SUPABASE_SERVICE_ROLE_KEY;
 const authHeader=request.headers.get("authorization")||"";
 const token=authHeader.startsWith("Bearer ")?authHeader.slice(7):"";
 if(!url||!serviceKey||!token)return {error:NextResponse.json({error:"Admin authentication required."},{status:401})};
 const auth=createClient(url,serviceKey,{auth:{persistSession:false,autoRefreshToken:false}});
 const {data:{user},error}=await auth.auth.getUser(token);
 if(error||!user||user.app_metadata?.role!=="admin")return {error:NextResponse.json({error:"Admin access required."},{status:403})};
 return {db:auth,user};
}
export async function GET(request:NextRequest){
 const result=await adminClient(request);if("error" in result)return result.error;
 const {data,error}=await result.db.from("pixel_provider_secrets").select("updated_at").eq("platform","meta").maybeSingle();
 if(error)return NextResponse.json({error:"Meta credential status unavailable."},{status:500});
 return NextResponse.json({configured:Boolean(data),updatedAt:data?.updated_at||null});
}
export async function POST(request:NextRequest){
 const result=await adminClient(request);if("error" in result)return result.error;
 try{
  const body=await request.json();
  if(body.action==="test"){
   const [{data:secret},{data:pixel}]=await Promise.all([
    result.db.from("pixel_provider_secrets").select("secret_ciphertext").eq("platform","meta").maybeSingle(),
    result.db.from("pixel_integrations").select("pixel_id").eq("platform","meta").maybeSingle()
   ]);
   if(!secret?.secret_ciphertext||!pixel?.pixel_id)return NextResponse.json({error:"Meta token এবং Pixel ID আগে সংরক্ষণ করুন।"},{status:400});
   try{
    const token=decryptPixelSecret(secret.secret_ciphertext);
    const response=await fetch("https://graph.facebook.com/"+(process.env.META_GRAPH_API_VERSION||"v25.0")+"/"+encodeURIComponent(pixel.pixel_id)+"?fields=id&access_token="+encodeURIComponent(token));
    const payload=await response.json();
    if(!response.ok)return NextResponse.json({error:"Meta API connection failed. Token permission ও Pixel access যাচাই করুন।"},{status:400});
    return NextResponse.json({ok:true,pixelId:payload.id||pixel.pixel_id});
   }catch{return NextResponse.json({error:"Meta credential decrypt বা API test করা যায়নি।"},{status:500})}
  }
  const accessToken=String(body.accessToken||"").trim();
  if(accessToken.length<20||accessToken.length>4096)return NextResponse.json({error:"Valid Meta Conversions API access token দিন।"},{status:400});
  const ciphertext=encryptPixelSecret(accessToken);
  const {error}=await result.db.from("pixel_provider_secrets").upsert({platform:"meta",secret_ciphertext:ciphertext,updated_at:new Date().toISOString(),updated_by:result.user.id},{onConflict:"platform"});
  if(error)return NextResponse.json({error:"Meta access token সংরক্ষণ করা যায়নি।"},{status:500});
  return NextResponse.json({ok:true,configured:true});
 }catch(e){return NextResponse.json({error:e instanceof Error?e.message:"Credential save failed."},{status:500})}
}
export async function DELETE(request:NextRequest){
 const result=await adminClient(request);if("error" in result)return result.error;
 const {error}=await result.db.from("pixel_provider_secrets").delete().eq("platform","meta");
 if(error)return NextResponse.json({error:"Meta credential মুছে ফেলা যায়নি।"},{status:500});
 return NextResponse.json({ok:true,configured:false});
}
