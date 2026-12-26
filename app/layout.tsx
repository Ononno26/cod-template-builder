import type {Metadata} from "next";
import "./globals.css";
import GlobalMarketingPixelTracker from "@/components/global-marketing-pixel-tracker";
export const metadata:Metadata={title:"Palicion | Wear Comfort With Quality",description:"বাংলাদেশি অনলাইন ব্যবসার জন্য পূর্ণাঙ্গ ই-কমার্স স্টোরফ্রন্ট, পণ্য, কার্ট, চেকআউট ও ল্যান্ডিং পেজ।"};
export default function RootLayout({children}:{children:React.ReactNode}){return <html lang="bn"><body>{children}<GlobalMarketingPixelTracker/></body></html>}
