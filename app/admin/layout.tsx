"use client";

import {useState} from "react";
import Link from "next/link";
import {usePathname} from "next/navigation";
import {ChartNoAxesCombined,Image,Layers,MapPin,Menu,Package,PackagePlus,Tags,Tag,PackageSearch,ScanEye,ShieldCheck,ShoppingBag,Truck,X,Store,Settings,Users,LayoutGrid} from "lucide-react";

const nav=[
 {href:"/admin",label:"Dashboard",icon:ChartNoAxesCombined},
 {href:"/dashboard/storefront",label:"Storefront Design",icon:Store},
 {href:"/dashboard/storefront#sections",label:"Sections",icon:LayoutGrid},
 {href:"/dashboard/storefront#settings",label:"Settings",icon:Settings},
 {href:"/admin/staff",label:"Staff",icon:Users},
 {href:"/dashboard/store",label:"Store & Products",icon:Package},
 {href:"/admin/products",label:"Products",icon:Package},
 {href:"/admin/products/new",label:"Add Product",icon:PackagePlus},
 {href:"/admin/categories",label:"Categories",icon:Tags},
 {href:"/admin/categories/new",label:"Add Category",icon:Tag},
 {href:"/dashboard",label:"Landing Pages",icon:Layers},
 {href:"/dashboard/orders",label:"Orders",icon:ShoppingBag},
 {href:"/admin/tracking",label:"Tracking Management",icon:PackageSearch},
 {href:"/admin/couriers",label:"Courier Integration",icon:Truck},
 {href:"/admin/pixels",label:"Pixel Integration",icon:ScanEye},
 {href:"/admin/media",label:"Media Library",icon:Image},
 {href:"/admin/delivery-zones",label:"Delivery Zones",icon:MapPin}
];

export default function AdminLayout({children}:{children:React.ReactNode}){
 const pathname=usePathname();
 const [open,setOpen]=useState(false);
 const links=(mobile=false)=><nav className="mt-5 space-y-1">{nav.map(item=>{
  const active=pathname===item.href|| (item.href!=="/admin"&&pathname.startsWith(item.href+"/"));
  return <Link key={item.href} href={item.href} onClick={()=>mobile&&setOpen(false)} className={"flex items-center gap-3 rounded-lg px-3 py-3 text-xs font-bold "+(active?"bg-teal-50 text-teal-800":"text-slate-600 hover:bg-slate-50")}><item.icon size={16}/>{item.label}</Link>
 })}</nav>;
 const brand=<div className="flex items-center gap-2 border-b pb-5"><span className="grid size-10 place-items-center rounded-xl bg-teal-700 text-white"><ShieldCheck size={20}/></span><div><b className="block text-sm">Palicion</b><span className="text-[10px] text-slate-400">ADMIN CONTROL PANEL</span></div></div>;
 return <div className="min-h-screen">
  <div style={{left:0,right:"auto",justifyContent:"flex-start"}} className="fixed !left-0 !right-auto top-0 z-40 flex h-14 w-full items-center !justify-start gap-3 border-b bg-white px-4 lg:hidden"><button type="button" onClick={()=>setOpen(true)} aria-label="Open admin navigation" aria-expanded={open} style={{marginRight:"auto",flexShrink:0}} className="grid size-10 shrink-0 place-items-center rounded-lg border text-slate-700"><Menu size={19}/></button><span className="grid size-8 place-items-center rounded-lg bg-teal-700 text-white"><ShieldCheck size={17}/></span><b className="text-sm">Palicion Admin</b></div>
  {open&&<div className="fixed inset-0 z-50 lg:hidden"><button type="button" aria-label="Close navigation" onClick={()=>setOpen(false)} className="absolute inset-0 bg-slate-950/40"/><aside className="absolute inset-y-0 left-0 right-auto w-72 max-w-[85vw] overflow-y-auto bg-white p-4 shadow-2xl"><div className="flex items-center justify-between">{brand}<button type="button" aria-label="Close menu" onClick={()=>setOpen(false)} className="rounded-lg p-2 text-slate-500 hover:bg-slate-100"><X size={19}/></button></div>{links(true)}<div className="absolute bottom-4 left-4 right-4 rounded-xl bg-slate-50 p-3 text-[10px] leading-5 text-slate-500">Admin access is controlled by Supabase App Metadata.</div></aside></div>}
  <aside className="fixed inset-y-0 left-0 hidden w-60 border-r bg-white p-4 lg:block">{brand}{links()}<div className="absolute bottom-4 left-4 right-4 rounded-xl bg-slate-50 p-3 text-[10px] leading-5 text-slate-500">Admin access is controlled by Supabase App Metadata.</div></aside>
  <div className="pt-14 lg:pt-0 lg:pl-60">{children}</div>
 </div>
}
