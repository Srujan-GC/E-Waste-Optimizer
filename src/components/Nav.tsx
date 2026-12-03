import Link from "next/link";
import {Leaf,Menu} from "lucide-react";
export default function Nav(){return <header className="container nav"><Link className="brand" href="/"><span className="brandmark"><Leaf size={21}/></span>EcoWard</Link><nav className="navlinks"><Link href="/explore">Explore map</Link><Link href="/wards">City wards</Link><Link href="/report">Report bin</Link><Link href="/pickup">Pickup</Link><Link href="/rewards">Rewards</Link></nav><Link className="btn" href="/dashboard">My dashboard</Link><Menu className="mobile-menu"/></header>}
