import {NextRequest,NextResponse} from "next/server";
import {createClient} from "@supabase/supabase-js";
export const runtime="nodejs";
const csv=(value:unknown)=>{const text=String(value??"");return '"'+text.replace(/"/g,'""')+'"';};
export async function GET(request:NextRequest){
 const url=process.env.NEXT_PUBLIC_SUPABASE_URL,key=process.env.SUPABASE_SERVICE_ROLE_KEY,auth=request.headers.get("authorization")||"",token=auth.startsWith("Bearer ")?auth.slice(7):"";
 if(!url||!key||!token)return NextResponse.json({error:"Admin authentication required."},{status:401});
 const db=createClient(url,key,{auth:{persistSession:false,autoRefreshToken:false}});
 const {data:{user},error:authError}=await db.auth.getUser(token);
 if(authError||!user||user.app_metadata?.role!=="admin")return NextResponse.json({error:"Admin access required."},{status:403});
 const from=request.nextUrl.searchParams.get("from"),to=request.nextUrl.searchParams.get("to"),status=request.nextUrl.searchParams.get("status")||"all";
 let query=db.from("store_orders").select("id,order_number,customer_name,customer_phone,customer_address,total_amount,status,created_at,payment_method").order("created_at",{ascending:false}).limit(5000);
 if(from&&/^\\d{4}-\\d{2}-\\d{2}$/.test(from))query=query.gte("created_at",from+"T00:00:00.000Z");
 if(to&&/^\\d{4}-\\d{2}-\\d{2}$/.test(to))query=query.lt("created_at",new Date(Date.parse(to+"T00:00:00.000Z")+86400000).toISOString());
 if(["pending","confirmed","processing","shipped","delivered","cancelled"].includes(status))query=query.eq("status",status);
 const {data,error}=await query;
 if(error)return NextResponse.json({error:"CSV Export-এর অর্ডার পাওয়া যায়নি।"},{status:500});
 const header=["event_name","event_time","event_time_timezone","event_id","action_source","order_id","currency","value","phone","fn","ln","ct","st","country"];
 const rows=(data||[]).map(o=>{
  const parts=String(o.customer_name||"").trim().split(/\\s+/),first=parts.shift()||"",last=parts.join(" ");
  const address=String(o.customer_address||"");
  const phone=String(o.customer_phone||"").replace(/[^0-9]/g,"");
  return ["Purchase",Math.floor(new Date(o.created_at).getTime()/1000),"Asia/Dhaka","palicion_"+o.id,"website",o.order_number||o.id,"BDT",Number(o.total_amount||0).toFixed(2),phone,first,last,address,"","BD"];
 });
 const body=[header,...rows].map(row=>row.map(csv).join(",")).join("\r\n");
 return new NextResponse("\\uFEFF"+body,{headers:{"Content-Type":"text/csv; charset=utf-8","Content-Disposition":'attachment; filename="palicion-facebook-purchases.csv"',"Cache-Control":"no-store"}});
}
