import {templates} from "@/data/templates";

export type TemplateDesign = {
  index:number; slug:string; accent:string; accentSoft:string; canvas:string; hero:string;
  heroInner:string; image:string; benefits:string; benefitCard:string; offer:string; offerPrice:string;
  order:string; productCard:string; button:string; radius:string; eyebrow:string; layout:number;
};

const darkIndexes=[3,6,16,17,20,22,25,30,36,40,44,47];
const palettes = Array.from({length:50},(_,i)=>{
 const hue=Math.round((i*137.508)%360);
 return darkIndexes.includes(i)
  ? [`hsl(${hue} 70% 48%)`,`hsl(${hue} 38% 24%)`,`hsl(${hue} 35% 13%)`]
  : [`hsl(${hue} 72% 34%)`,`hsl(${hue} 85% 93%)`,`hsl(${hue} 65% 98%)`];
});
const heroLayouts = [
 "text-center","text-left","text-center","text-left","text-center","text-center","text-left","text-center","text-left","text-center",
 "text-center","text-left","text-center","text-left","text-center","text-center","text-left","text-center","text-left","text-center",
 "text-center","text-left","text-center","text-left","text-center","text-center","text-left","text-center","text-left","text-center",
 "text-center","text-left","text-center","text-left","text-center","text-center","text-left","text-center","text-left","text-center",
 "text-center","text-left","text-center","text-left","text-center","text-center","text-left","text-center","text-left","text-center"
];
const heroInnerLayouts = [
 "flex flex-col items-center","grid grid-cols-1 items-center gap-5 sm:grid-cols-2","flex flex-col-reverse items-center gap-4","grid grid-cols-1 items-center gap-5 sm:grid-cols-[1.15fr_.85fr]","flex flex-col items-center",
 "grid grid-cols-1 items-center gap-5 sm:grid-cols-2","flex flex-col-reverse items-start gap-4 sm:flex-row","grid grid-cols-1 items-center gap-5 sm:grid-cols-2","flex flex-col items-start","grid grid-cols-1 items-center gap-5 sm:grid-cols-2",
 "flex flex-col items-center","grid grid-cols-1 items-center gap-5 sm:grid-cols-2","flex flex-col-reverse items-center gap-4","grid grid-cols-1 items-center gap-5 sm:grid-cols-[.85fr_1.15fr]","flex flex-col items-center",
 "grid grid-cols-1 items-center gap-5 sm:grid-cols-2","flex flex-col-reverse items-start gap-4 sm:flex-row","grid grid-cols-1 items-center gap-5 sm:grid-cols-2","flex flex-col items-start","grid grid-cols-1 items-center gap-5 sm:grid-cols-2",
 "flex flex-col items-center","grid grid-cols-1 items-center gap-5 sm:grid-cols-2","flex flex-col-reverse items-center gap-4","grid grid-cols-1 items-center gap-5 sm:grid-cols-[.85fr_1.15fr]","flex flex-col items-center",
 "grid grid-cols-1 items-center gap-5 sm:grid-cols-2","flex flex-col-reverse items-start gap-4 sm:flex-row","grid grid-cols-1 items-center gap-5 sm:grid-cols-2","flex flex-col items-start","grid grid-cols-1 items-center gap-5 sm:grid-cols-2",
 "flex flex-col items-center","grid grid-cols-1 items-center gap-5 sm:grid-cols-2","flex flex-col-reverse items-center gap-4","grid grid-cols-1 items-center gap-5 sm:grid-cols-[.85fr_1.15fr]","flex flex-col items-center",
 "grid grid-cols-1 items-center gap-5 sm:grid-cols-2","flex flex-col-reverse items-start gap-4 sm:flex-row","grid grid-cols-1 items-center gap-5 sm:grid-cols-2","flex flex-col items-start","grid grid-cols-1 items-center gap-5 sm:grid-cols-2",
 "flex flex-col items-center","grid grid-cols-1 items-center gap-5 sm:grid-cols-2","flex flex-col-reverse items-center gap-4","grid grid-cols-1 items-center gap-5 sm:grid-cols-[.85fr_1.15fr]","flex flex-col items-center",
 "grid grid-cols-1 items-center gap-5 sm:grid-cols-2","flex flex-col-reverse items-start gap-4 sm:flex-row","grid grid-cols-1 items-center gap-5 sm:grid-cols-2","flex flex-col items-start","grid grid-cols-1 items-center gap-5 sm:grid-cols-2"
];
const benefitLayouts = ["grid-cols-1","grid-cols-2","sm:grid-cols-3","grid-cols-1 sm:grid-cols-2","grid-cols-2 sm:grid-cols-3"];
const offerLayouts = ["rounded-none","rounded-2xl","rounded-full","rounded-xl border-2","rounded-lg"];
const orderLayouts = ["rounded-none","rounded-2xl","rounded-t-3xl","rounded-xl border-2","rounded-lg shadow-inner"];
const imageLayouts = ["rounded-none","rounded-2xl","rounded-full","rounded-[2rem]","rounded-xl","rounded-lg","rounded-[3rem_0_3rem_0]","rounded-[0_2rem_0_2rem]","rounded-full","rounded-3xl"];
const slugs = [
"single-product-cod","premium-product-showcase","problem-solution-product","before-after-product","feature-focus-landing","product-review-landing","one-click-order-page","product-comparison","new-arrival-product","gift-product-landing",
"combo-bundle-offer","buy-1-get-1","family-pack-bundle","kitchen-combo-set","home-essentials-bundle","tiered-quantity-offer","limited-time-flash-sale","mega-discount-landing","festival-sale-page","clearance-sale","weekend-deal",
"video-sales-vsl","short-reel-product-page","video-testimonial-page","demo-how-it-works","creator-review-landing","home-service-booking","appointment-booking","repair-service-landing","consultation-booking",
"course-enrollment","workshop-registration","digital-product-sales","ebook-sales-page","fashion-collection","beauty-product-store","gadget-product-store","kitchen-home-store","furniture-product-page","grocery-order-page",
"real-estate-lead-page","property-booking-page","restaurant-food-order","cloud-kitchen-landing","event-ticket-landing","local-business-lead","whatsapp-order-landing","cod-trust-builder","pre-order-launch","multi-variant-product"
];

export function getTemplateDesign(slug?:string):TemplateDesign {
 const index=Math.max(0,slugs.indexOf(slug||""));
 const palette=palettes[index%palettes.length];
 const layout=index;
 const isDark=darkIndexes.includes(index);
 return {
  index,slug:slugs[index]||"single-product-cod",accent:palette[0],accentSoft:palette[1],canvas:palette[2],
  hero: isDark?"text-white":"text-slate-900",
  heroInner:heroInnerLayouts[layout%10]+" "+["sm:gap-x-3","sm:gap-x-5","sm:gap-x-7","sm:gap-x-9","sm:gap-x-12"][Math.floor(layout/10)],
  image:"overflow-hidden border bg-white/90 p-3 shadow-xl "+imageLayouts[index%imageLayouts.length]+" "+["aspect-square","aspect-[4/5]","aspect-[5/4]","aspect-[3/4]","aspect-[6/5]"][Math.floor(index/10)],
  benefits:"grid gap-3 "+benefitLayouts[index%benefitLayouts.length]+" "+["auto-rows-fr","items-stretch","items-start","content-start","place-items-stretch"][Math.floor(index/10)],
  benefitCard:"border p-4 text-sm "+(index%3===0?"shadow-sm":index%3===1?"shadow-md":"")+" "+["border-l-4","border-t-4","border-dashed","border-double",""][Math.floor(index/10)],
  offer:"p-6 text-center "+offerLayouts[index%offerLayouts.length]+" "+["border-y-4","shadow-xl","ring-4 ring-offset-2","border-l-8","shadow-inner"][Math.floor(index/10)],
  offerPrice:"text-3xl font-black",
  order:"p-5 sm:p-7 "+orderLayouts[index%orderLayouts.length]+" "+["border-t-4","shadow-xl","ring-1 ring-offset-4","border-l-4","shadow-inner"][Math.floor(index/10)],
  productCard:"border p-3 "+imageLayouts[(index+3)%imageLayouts.length]+" "+["shadow-sm","shadow-md","border-dashed","border-2",""][Math.floor(index/10)],
  button:"inline-flex items-center justify-center px-7 py-3 font-bold text-white "+(index%4===0?"rounded-full":index%4===1?"rounded-none":index%4===2?"rounded-xl":"rounded-md"),
  radius:index%5===0?"rounded-none":index%5===1?"rounded-2xl":index%5===2?"rounded-[2rem]":index%5===3?"rounded-lg":"rounded-xl",
  eyebrow:index%2===0?"uppercase tracking-widest":"normal-case tracking-wide",
  layout
 };
}

export const templateDesigns = templates.map(t=>getTemplateDesign(t.slug));
