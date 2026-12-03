import type {Metadata} from "next";
import "./globals.css";
import Nav from "@/components/Nav";
import Footer from "@/components/Footer";
export const metadata:Metadata={title:"EcoWard | Bengaluru E-Waste Optimizer",description:"Find e-waste collection points, report bins and schedule pickups across Bengaluru."};
export default function RootLayout({children}:{children:React.ReactNode}){return <html lang="en"><body><Nav/><main>{children}</main><Footer/></body></html>}
